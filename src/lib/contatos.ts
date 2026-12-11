// Contatos e renda do polo ativo. Funções puras: rodam no navegador e no servidor.
import type { Processo } from "./processos";

export type Falha = "nao_encontrado" | "erro" | "sem_acesso";

export type ConsultaCpf =
  | { estado: "ok"; nome: string; renda: number | null; telefones: string[] }
  | { estado: Falha };

export interface Socio {
  nome: string;
  /** Só com o CPF completo; sócio mascarado ou pessoa jurídica vem como null. */
  cpf: string | null;
}

export type ConsultaCnpj =
  | { estado: "ok"; razaoSocial: string; capitalSocial: number | null; socios: Socio[] }
  | { estado: Falha };

export interface Consultas {
  cpfs: Record<string, ConsultaCpf>;
  cnpjs: Record<string, ConsultaCnpj>;
}
export const CONSULTAS_VAZIAS: Consultas = { cpfs: {}, cnpjs: {} };

/** Empresas com mais sócios que isso não têm os sócios consultados (evita gastar créditos). */
export const LIMITE_SOCIOS_PADRAO = 10;

export interface SocioContato {
  nome: string;
  /** sem_cpf: o CPF veio mascarado ou o sócio é empresa, então não dá para consultar. */
  status: "ok" | "sem_cpf" | "sem_retorno" | "pendente";
  telefones: string[];
}

export interface ContatoProcesso {
  /** pendente: falta consultar; sem_retorno: a consulta não trouxe nada. */
  status: "sem_documento" | "pendente" | "sem_retorno" | "ok";
  /** Maior renda presumida entre as pessoas consultadas (a pessoa, ou os sócios da empresa). */
  renda: number | null;
  telefones: string[];
  empresas: { cnpj: string; razaoSocial: string; capitalSocial: number | null; qtdSocios: number }[];
  /** Maior quadro societário entre as empresas do polo ativo; null se nenhuma foi consultada. */
  qtdSocios: number | null;
  /** Sócios das empresas do polo ativo e o que foi achado de cada um. */
  socios: SocioContato[];
  /** Há empresa cujos sócios não foram consultados por passar do limite. */
  sociosIgnorados: boolean;
  /** Tudo veio do próprio arquivo, que já está no texto exportado. */
  doArquivo: boolean;
}

/** Contatos que o arquivo de processos já traz antes do polo ativo. */
export interface ContatoArquivo {
  cpf: string;
  renda: number | null;
  telefones: string[];
}

export const digitos = (s: string): string => s.replace(/\D/g, "");

/** "11987654321" -> "(11) 98765-4321"; devolve null se não parecer um telefone brasileiro. */
export function formatarTelefone(bruto: string): string | null {
  let d = digitos(bruto);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return null;
}

/** Formata e tira números repetidos, mantendo a ordem. */
export function telefonesUnicos(brutos: string[]): string[] {
  const vistos = new Set<string>();
  for (const b of brutos) {
    const t = formatarTelefone(b);
    if (t) vistos.add(t);
  }
  return [...vistos];
}

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Aceita 8500, "8500.00" e "R$ 8.500,00". */
function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const limpo = v.replace(/[^\d.,-]/g, "");
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const n = Number(normal);
  return normal !== "" && Number.isFinite(n) ? n : null;
}
export const lerNumero = numero;

function coletarTelefones(valor: unknown, saida: string[]): void {
  if (typeof valor === "string") saida.push(valor);
  else if (Array.isArray(valor)) for (const v of valor) coletarTelefones(v, saida);
  else {
    const o = obj(valor);
    if (o) coletarTelefones(o["telefone"] ?? o["phone"], saida);
  }
}

/** A API devolve o dossiê em `body` (CPF) ou `data` (CNPJ). */
const corpo = (json: unknown) => obj(obj(json)?.["body"]) ?? obj(obj(json)?.["data"]);

/** Lê a resposta de GET /cpf da Snoop. */
export function interpretarCpf(json: unknown): ConsultaCpf {
  const d = corpo(json);
  if (!d) return { estado: "nao_encontrado" };
  const brutos: string[] = [];
  for (const campo of [
    "phones",
    "datasus_phones",
    "telefones_assecc",
    "vivo_linhas",
    "historico_telefones",
    "telefones_operadoras",
  ]) {
    coletarTelefones(d[campo], brutos);
  }
  coletarTelefones(obj(d["serasa_completo"])?.["telefones"], brutos);
  return {
    estado: "ok",
    nome: texto(d["name"]) || texto(d["nome"]),
    renda:
      numero(d["income"]) ??
      numero(obj(obj(d["renda_estimativas"])?.["presumida"])?.["valor"]) ??
      numero(obj(d["salary"])?.["renda_presumida"]) ??
      numero(d["renda"]),
    telefones: telefonesUnicos(brutos),
  };
}

/** Lê a resposta de GET /cnpj da Snoop. */
export function interpretarCnpj(json: unknown): ConsultaCnpj {
  const d = obj(obj(json)?.["data"]) ?? corpo(json);
  if (!d) return { estado: "nao_encontrado" };
  const quadro = Array.isArray(d["quadro_societario"]) ? d["quadro_societario"] : [];
  const socios: Socio[] = [];
  for (const item of quadro) {
    const s = obj(item);
    if (!s) continue;
    const doc = texto(s["cpf_cnpj"]);
    const d11 = digitos(doc);
    socios.push({ nome: texto(s["nome"]), cpf: !doc.includes("*") && d11.length === 11 ? d11 : null });
  }
  return {
    estado: "ok",
    razaoSocial: texto(d["razao_social"]),
    capitalSocial: numero(d["capital_social"]),
    socios,
  };
}

/** CPFs e CNPJs (só dígitos, tamanho certo) do polo ativo. */
export function docsAtivo(p: Processo): { tipo: "CPF" | "CNPJ"; doc: string }[] {
  const achados = new Map<string, { tipo: "CPF" | "CNPJ"; doc: string }>();
  for (const parte of p.ativo.partes) {
    if (!parte.tipoDoc) continue;
    const doc = digitos(parte.doc ?? "");
    if (doc.length === (parte.tipoDoc === "CPF" ? 11 : 14)) {
      achados.set(`${parte.tipoDoc}:${doc}`, { tipo: parte.tipoDoc, doc });
    }
  }
  return [...achados.values()];
}

const refazer = (e: { estado: string } | undefined) =>
  !e || e.estado === "erro" || e.estado === "sem_acesso";

/** O arquivo já traz telefones de um requerente (pessoa), então consultar seria gastar crédito à toa. */
const jaTemContato = (p: Processo) => {
  const a = p.contatoArquivo;
  return !!a && a.telefones.length > 0 && docsAtivo(p).some((d) => d.tipo === "CPF" && d.doc === a.cpf);
};

/** O que ainda falta consultar. Sócios só aparecem depois que o CNPJ da empresa foi consultado. */
export function pendenciasContato(
  processos: Processo[],
  c: Consultas,
  limiteSocios = LIMITE_SOCIOS_PADRAO,
  tentados: ReadonlySet<string> = new Set(),
): { cnpjs: string[]; cpfs: string[] } {
  const cnpjs = new Set<string>();
  const cpfs = new Set<string>();
  const addCpf = (doc: string) => {
    if (refazer(c.cpfs[doc]) && !tentados.has(`CPF:${doc}`)) cpfs.add(doc);
  };
  for (const p of processos) {
    if (jaTemContato(p)) continue;
    for (const { tipo, doc } of docsAtivo(p)) {
      if (tipo === "CPF") {
        addCpf(doc);
        continue;
      }
      const e = c.cnpjs[doc];
      if (refazer(e)) {
        if (!tentados.has(`CNPJ:${doc}`)) cnpjs.add(doc);
      } else if (e?.estado === "ok" && e.socios.length <= limiteSocios) {
        for (const s of e.socios) if (s.cpf) addCpf(s.cpf);
      }
    }
  }
  return { cnpjs: [...cnpjs], cpfs: [...cpfs] };
}

/** Junta o que foi consultado do polo ativo de um processo. */
export function contatoDoProcesso(
  p: Processo,
  c: Consultas,
  limiteSocios = LIMITE_SOCIOS_PADRAO,
): ContatoProcesso {
  const docs = docsAtivo(p);
  const saida: ContatoProcesso = {
    status: "sem_documento",
    renda: null,
    telefones: [],
    empresas: [],
    socios: [],
    qtdSocios: null,
    sociosIgnorados: false,
    doArquivo: false,
  };
  if (docs.length === 0) return saida;
  if (jaTemContato(p)) {
    const a = p.contatoArquivo!;
    return { ...saida, status: "ok", renda: a.renda, telefones: a.telefones, doArquivo: true };
  }

  let pendente = false;
  let achou = false;
  const rendas: number[] = [];
  const telefones: string[] = [];
  const somarCpf = (doc: string) => {
    const r = c.cpfs[doc];
    if (!r) {
      pendente = true;
      return;
    }
    if (r.estado !== "ok") return;
    achou = true;
    if (r.renda !== null) rendas.push(r.renda);
    telefones.push(...r.telefones);
  };

  for (const { tipo, doc } of docs) {
    if (tipo === "CPF") {
      const arq = p.contatoArquivo?.cpf === doc ? p.contatoArquivo : null;
      if (arq?.renda != null) rendas.push(arq.renda);
      somarCpf(doc);
      continue;
    }
    const e = c.cnpjs[doc];
    if (!e) {
      pendente = true;
      continue;
    }
    if (e.estado !== "ok") continue;
    achou = true;
    saida.empresas.push({
      cnpj: doc,
      razaoSocial: e.razaoSocial,
      capitalSocial: e.capitalSocial,
      qtdSocios: e.socios.length,
    });
    saida.qtdSocios = Math.max(saida.qtdSocios ?? 0, e.socios.length);
    if (e.socios.length > limiteSocios) {
      saida.sociosIgnorados = true;
      continue;
    }
    for (const s of e.socios) {
      if (!s.cpf) {
        saida.socios.push({ nome: s.nome, status: "sem_cpf", telefones: [] });
        continue;
      }
      const r = c.cpfs[s.cpf];
      if (!r) saida.socios.push({ nome: s.nome, status: "pendente", telefones: [] });
      else if (r.estado !== "ok") saida.socios.push({ nome: s.nome, status: "sem_retorno", telefones: [] });
      else saida.socios.push({ nome: s.nome, status: "ok", telefones: r.telefones });
      somarCpf(s.cpf);
    }
  }

  saida.renda = rendas.length ? Math.max(...rendas) : null;
  saida.telefones = telefonesUnicos(telefones);
  saida.status = pendente ? "pendente" : achou ? "ok" : "sem_retorno";
  return saida;
}

export const formatarReais = (n: number): string =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** O que mostrar no lugar dos telefones de um sócio. */
export function telefonesDoSocio(s: SocioContato): string {
  if (s.status === "ok") return s.telefones.length ? s.telefones.join("; ") : "nenhum encontrado";
  if (s.status === "sem_cpf") return "CPF indisponível, não consultado";
  if (s.status === "sem_retorno") return "sem retorno da consulta";
  return "ainda não consultado";
}

/** Linhas acrescentadas ao processo na exportação. */
export function linhasContato(c: ContatoProcesso | undefined): string[] {
  if (!c || c.status !== "ok" || c.doArquivo) return [];
  const linhas: string[] = [];
  if (c.renda !== null) linhas.push(`💰 Renda presumida: ${formatarReais(c.renda)}`);
  for (const e of c.empresas) {
    const capital = e.capitalSocial !== null ? `capital social ${formatarReais(e.capitalSocial)}, ` : "";
    linhas.push(`🏢 ${e.razaoSocial || e.cnpj}: ${capital}${e.qtdSocios} sócio(s)`);
  }
  if (c.empresas.length === 0) {
    linhas.push(`📞 Telefones: ${c.telefones.length ? c.telefones.join("; ") : "nenhum encontrado"}`);
  } else if (c.socios.length > 0) {
    linhas.push("👥 Sócios:");
    for (const s of c.socios) {
      linhas.push(`👤 Nome -- ${s.nome}`, `📞 Telefones -- ${telefonesDoSocio(s)}`);
    }
  }
  return linhas;
}
