// Leitura e triagem dos arquivos TXT de processos. Tudo aqui roda no navegador.

import {
  digitos,
  lerNumero,
  linhasContato,
  telefonesUnicos,
  type ContatoArquivo,
  type ContatoProcesso,
} from "./contatos";

export type TipoDoc = "CNPJ" | "CPF";
export interface Parte {
  nome: string;
  tipoDoc?: TipoDoc;
  doc?: string;
}
export interface Advogado {
  nome: string;
  oab?: string;
}
export interface Polo {
  partes: Parte[];
  advogados: Advogado[];
}
export type Cenario = "PJ_PJ" | "PJ_PF" | "PF_PJ" | "PF_PF";
export type Grupo = Cenario | "NAO_INTERESSANTE" | "ENCERRADO" | "DUPLICADO";

export interface Processo {
  id: string;
  numero: string;
  numeroDigitos: string;
  ativo: Polo;
  passivo: Polo;
  natureza: string;
  valorCausa: string;
  dataInicio: string;
  classe: string;
  tribunal: string;
  orgao: string;
  dataCaptura: string;
  oabConsultante: string;
  arquivo: string;
  oabArquivo: string;
  /** Texto original do processo, usado na exportação. */
  corpo: string;
  cenario: Cenario;
  /** Verdadeiro quando faltou CPF/CNPJ e o tipo foi deduzido pelo nome. */
  cenarioInferido: boolean;
  /** Contatos que o próprio arquivo já traz (CPF, renda e telefones); null se não vierem. */
  contatoArquivo: ContatoArquivo | null;
}

export interface ArquivoLido {
  oab: string;
  totalInformado: number | null;
  geradoEm: string;
  processos: Processo[];
}

export type Andamento =
  | { estado: "ok"; movimento: string; data: string; grau: string }
  | { estado: "nao_encontrado" | "erro" | "sem_suporte" };

export interface Regras {
  /** Termos procurados nos nomes das partes. */
  nomes: string[];
  /** Termos procurados na natureza da ação. */
  naturezas: string[];
  /** Últimas movimentações que indicam processo encerrado. */
  movimentos: string[];
  /** Empresa no polo ativo com mais sócios que isso vai para "Não interessantes". */
  maxSocios: number;
}

export const REGRAS_PADRAO: Regras = {
  nomes: [
    "condomínio",
    "advocacia",
    "advogados",
    "Sicredi",
    "Bradesco",
    "Sicoob",
    "Safra",
    "Itaú",
    "Santander",
    "Nubank",
    "Município de",
  ],
  naturezas: [
    "Inventário e Partilha",
    "condomínio",
    "condominiais",
    "condominial",
    "advocacia",
    "advogados",
  ],
  movimentos: ["Arquivado Definitivamente", "Baixa Definitiva"],
  maxSocios: 4,
};

export const normalizar = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Casa o termo como palavra(s) inteira(s), sem diferenciar acentos ou maiúsculas. */
export function contemTermo(texto: string, termo: string): boolean {
  const t = normalizar(termo);
  if (!t) return false;
  return ` ${normalizar(texto)} `.includes(` ${t} `);
}

const RE_EMPRESA =
  /\b(ltda|s a|sa|eireli|me|epp|mei|cia|companhia|banco|condominio|associacao|estado|municipio|prefeitura|fazenda|uniao|instituto|fundacao|cooperativa|sociedade|empresa|comercio|industria|servicos|construtora|incorporadora|advocacia|advogados)\b/;

function tipoPolo(polo: Polo): { pj: boolean; inferido: boolean } {
  const comDoc = polo.partes.find((p) => p.tipoDoc);
  if (comDoc) return { pj: comDoc.tipoDoc === "CNPJ", inferido: false };
  const nome = polo.partes[0]?.nome ?? "";
  return { pj: RE_EMPRESA.test(normalizar(nome)), inferido: true };
}

export function classificar(ativo: Polo, passivo: Polo): { cenario: Cenario; inferido: boolean } {
  const a = tipoPolo(ativo);
  const p = tipoPolo(passivo);
  const cenario = `${a.pj ? "PJ" : "PF"}_${p.pj ? "PJ" : "PF"}` as Cenario;
  return { cenario, inferido: a.inferido || p.inferido };
}

const limpar = (linha: string) => linha.replace(/^[^\p{L}\p{N}(]+/u, "").trim();

function montarProcesso(linhas: string[], id: string, arquivo: string, oabArquivo: string): Processo {
  const ativo: Polo = { partes: [], advogados: [] };
  const passivo: Polo = { partes: [], advogados: [] };
  const dados: Record<string, string> = {};
  let numero = "";
  let secao: "pre" | "ativo" | "passivo" | "dados" = "pre";
  const previo: { cpf?: string; renda?: string; telefones?: string } = {};

  for (const bruta of linhas) {
    const l = limpar(bruta);
    if (!l) continue;
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^PROCESSO\s*:\s*(.+)$/i))) {
      numero = (m[1] ?? "").trim();
      continue;
    }
    if (/^Requerente\b/i.test(l)) {
      secao = "ativo";
      continue;
    }
    if (/^Requerido\b/i.test(l)) {
      secao = "passivo";
      continue;
    }
    if (/^Dados da A/i.test(l)) {
      secao = "dados";
      continue;
    }
    if (secao === "pre") {
      if ((m = l.match(/^CPF\s*:\s*(.*)$/i))) previo.cpf = m[1] ?? "";
      else if ((m = l.match(/^Renda Presumida\s*:\s*(.*)$/i))) previo.renda = m[1] ?? "";
      else if ((m = l.match(/^Telefones\s*:\s*(.*)$/i))) previo.telefones = m[1] ?? "";
      continue;
    }
    if (secao === "ativo" || secao === "passivo") {
      const polo = secao === "ativo" ? ativo : passivo;
      if ((m = l.match(/^Nome\s*:\s*(.*)$/i))) {
        polo.partes.push({ nome: (m[1] ?? "").trim() });
      } else if ((m = l.match(/^(?:Doc\.?\s*:\s*)?(CNPJ|CPF)\s*:\s*(.*)$/i))) {
        const parte = polo.partes.at(-1);
        if (parte) {
          parte.tipoDoc = (m[1] ?? "").toUpperCase() as TipoDoc;
          parte.doc = (m[2] ?? "").trim();
        }
      } else if ((m = l.match(/^Advogado\s*:\s*(.*)$/i))) {
        polo.advogados.push({ nome: (m[1] ?? "").trim() });
      } else if ((m = l.match(/^OAB\s*:\s*(.*)$/i))) {
        const adv = polo.advogados.at(-1);
        if (adv) adv.oab = (m[1] ?? "").trim();
      }
    } else if (secao === "dados") {
      if ((m = l.match(/^([^:]+):\s*(.*)$/))) {
        dados[normalizar(m[1] ?? "")] = (m[2] ?? "").trim();
      }
    }
  }

  const achar = (...prefixos: string[]) => {
    for (const [k, v] of Object.entries(dados)) {
      if (prefixos.some((p) => k.startsWith(p))) return v;
    }
    return "";
  };
  const { cenario, inferido } = classificar(ativo, passivo);

  return {
    id,
    numero,
    numeroDigitos: numero.replace(/\D/g, ""),
    ativo,
    passivo,
    natureza: achar("natureza"),
    valorCausa: achar("valor da causa"),
    dataInicio: achar("data de in"),
    classe: achar("classe"),
    tribunal: achar("tribunal"),
    orgao: Object.entries(dados).find(([k]) => k.includes("julgador"))?.[1] ?? "",
    dataCaptura: achar("data de captura"),
    oabConsultante: achar("oab consultante"),
    arquivo,
    oabArquivo,
    corpo: linhas.join("\n").trim(),
    cenario,
    cenarioInferido: inferido,
    contatoArquivo: previo.cpf
      ? {
          cpf: digitos(previo.cpf),
          renda: previo.renda ? lerNumero(previo.renda) : null,
          telefones: telefonesUnicos((previo.telefones ?? "").split(/[,;]/)),
        }
      : null,
  };
}

export function parseArquivo(texto: string, arquivo = "arquivo.txt", prefixoId = "a"): ArquivoLido {
  const linhas = texto.replace(/\r\n?/g, "\n").split("\n");
  let oab = "";
  let totalInformado: number | null = null;
  let geradoEm = "";
  const blocos: string[][] = [];
  let atual: string[] | null = null;

  for (const linha of linhas) {
    const l = limpar(linha);
    if (/^PROCESSO\s+\d+\s*\/\s*\d+\s*$/i.test(l)) {
      atual = [];
      blocos.push(atual);
      continue;
    }
    if (/^[-=_\s]{5,}$/.test(linha)) continue;
    if (atual) {
      atual.push(linha.trimEnd());
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^OAB\s*:\s*(\S+)/i))) oab = m[1] ?? "";
    else if ((m = l.match(/^Total de processos\s*:\s*(\d+)/i))) totalInformado = Number(m[1]);
    else if ((m = l.match(/^Gerado em\s*:\s*(.*)$/i))) geradoEm = (m[1] ?? "").trim();
  }

  const processos = blocos
    .map((b, i) => montarProcesso(b, `${prefixoId}-${i}`, arquivo, oab))
    .filter((p) => p.numero || p.ativo.partes.length || p.passivo.partes.length);
  return { oab, totalInformado, geradoEm, processos };
}

/** Devolve o motivo pelo qual o processo não interessa ao escritório, ou null. */
export function motivoExclusao(p: Processo, regras: Regras): string | null {
  for (const termo of regras.naturezas) {
    if (contemTermo(p.natureza, termo)) return `Natureza contém "${termo.trim()}"`;
  }
  for (const parte of [...p.ativo.partes, ...p.passivo.partes]) {
    for (const termo of regras.nomes) {
      if (contemTermo(parte.nome, termo)) return `Parte contém "${termo.trim()}" (${parte.nome})`;
    }
  }
  return null;
}

export function movimentoEncerra(movimento: string, regras: Regras): boolean {
  return regras.movimentos.some((t) => contemTermo(movimento, t));
}

export type MarcaManual = "encerrado" | "manter";
export interface Triado {
  processo: Processo;
  grupo: Grupo;
  motivo?: string;
}

const CENARIOS = new Set<Grupo>(["PJ_PJ", "PJ_PF", "PF_PJ", "PF_PF"]);

/** Chaves que identificam o requerente: documento e nome. */
function chavesRequerente(p: Processo): string[] {
  const chaves: string[] = [];
  for (const parte of p.ativo.partes) {
    const d = digitos(parte.doc ?? "");
    if (d.length >= 11) chaves.push(`d:${d}`);
    const n = normalizar(parte.nome);
    if (n) chaves.push(`n:${n}`);
  }
  return chaves;
}

/** Ordem de antiguidade: ano do número único, depois data de início. Sem dado = mais novo. */
function idade(p: Processo): [number, number] {
  const ano = /^\d{20}$/.test(p.numeroDigitos) ? Number(p.numeroDigitos.slice(9, 13)) : Infinity;
  const m = p.dataInicio.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const data = m ? Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : Infinity;
  return [ano, data];
}

export function triar(
  processos: Processo[],
  regras: Regras,
  andamentos: Record<string, Andamento> = {},
  manual: Record<string, MarcaManual> = {},
  contatos: Record<string, ContatoProcesso> = {},
): Triado[] {
  const vistos = new Set<string>();
  const resultado = classificarTodos(processos, regras, andamentos, manual, vistos, contatos);

  // Mesmo requerente em mais de um processo aproveitável: fica só o mais antigo.
  const ordem = resultado
    .map((_, i) => i)
    .filter((i) => CENARIOS.has(resultado[i]!.grupo))
    .sort((a, b) => {
      const [anoA, dataA] = idade(processos[a]!);
      const [anoB, dataB] = idade(processos[b]!);
      return anoA - anoB || dataA - dataB || a - b;
    });
  const mantidos = new Map<string, string>();
  for (const i of ordem) {
    const processo = processos[i]!;
    const chaves = chavesRequerente(processo);
    const chave = chaves.find((c) => mantidos.has(c));
    const mantido = chave ? mantidos.get(chave) : undefined;
    if (mantido) {
      resultado[i] = {
        processo,
        grupo: "DUPLICADO",
        motivo: `Requerente repetido: mantido o processo mais antigo (${mantido})`,
      };
    }
    for (const c of chaves) if (!mantidos.has(c)) mantidos.set(c, mantido ?? (processo.numero || processo.id));
  }
  return resultado;
}

function classificarTodos(
  processos: Processo[],
  regras: Regras,
  andamentos: Record<string, Andamento>,
  manual: Record<string, MarcaManual>,
  vistos: Set<string>,
  contatos: Record<string, ContatoProcesso>,
): Triado[] {
  return processos.map((processo): Triado => {
    const n = processo.numeroDigitos;
    if (n) {
      if (vistos.has(n)) return { processo, grupo: "DUPLICADO", motivo: "Número repetido" };
      vistos.add(n);
    }
    const marca = manual[processo.id];
    if (marca === "manter") return { processo, grupo: processo.cenario };
    if (marca === "encerrado")
      return { processo, grupo: "ENCERRADO", motivo: "Marcado manualmente como encerrado" };
    const motivo = motivoExclusao(processo, regras);
    if (motivo) return { processo, grupo: "NAO_INTERESSANTE", motivo };
    const socios = contatos[processo.id]?.qtdSocios;
    if (socios != null && socios > regras.maxSocios) {
      return {
        processo,
        grupo: "NAO_INTERESSANTE",
        motivo: `Empresa com ${socios} sócios (o limite é ${regras.maxSocios})`,
      };
    }
    const and = andamentos[n];
    if (and?.estado === "ok" && movimentoEncerra(and.movimento, regras)) {
      return { processo, grupo: "ENCERRADO", motivo: `Última movimentação: ${and.movimento}` };
    }
    return { processo, grupo: processo.cenario };
  });
}

/** Índice da base pública do CNJ (DataJud) a partir do número único de 20 dígitos. */
export function aliasTribunal(numeroDigitos: string): string | null {
  if (!/^\d{20}$/.test(numeroDigitos)) return null;
  const j = numeroDigitos[13];
  const tr = numeroDigitos.slice(14, 16);
  const n = Number(tr);
  if (j === "8") {
    const ufs = [
      "ac", "al", "ap", "am", "ba", "ce", "dft", "es", "go", "ma", "mt", "ms", "mg", "pa",
      "pb", "pr", "pe", "pi", "rj", "rn", "rs", "ro", "rr", "sc", "se", "sp", "to",
    ];
    const uf = ufs[n - 1];
    return uf ? `tj${uf}` : null;
  }
  if (j === "4" && n >= 1 && n <= 6) return `trf${n}`;
  if (j === "5" && n >= 1 && n <= 24) return `trt${n}`;
  if (j === "3") return "stj";
  return null;
}

export function gerarTxt(
  lista: Processo[],
  agora = new Date(),
  contatos: Record<string, ContatoProcesso> = {},
): string {
  const oabs = [...new Set(lista.map((p) => p.oabArquivo).filter(Boolean))];
  const sep = "=".repeat(80);
  const cab = [
    `OAB: ${oabs.join(", ") || "-"}`,
    `Total de processos: ${lista.length}`,
    `Gerado em: ${agora.toLocaleString("pt-BR")}`,
    sep,
    "",
  ];
  const blocos = lista.map((p, i) => {
    const extra = linhasContato(contatos[p.id]);
    const corpo = extra.length ? `${p.corpo}\n${extra.join("\n")}` : p.corpo;
    return `PROCESSO ${i + 1}/${lista.length}\n${"-".repeat(60)}\n${corpo}\n\n${sep}\n`;
  });
  return cab.join("\n") + "\n" + blocos.join("\n");
}

/** Filtros da lista: valem sobre os processos já triados. */
export interface Filtros {
  busca: string;
  valorMin: number | null;
  valorMax: number | null;
  /** Nome do tribunal como vem no arquivo; vazio = todos. */
  tribunal: string;
  /** Só empresas do polo ativo com até esse número de sócios; vale para empresas já consultadas. */
  maxSocios: number | null;
}
export const FILTROS_VAZIOS: Filtros = {
  busca: "",
  valorMin: null,
  valorMax: null,
  tribunal: "",
  maxSocios: null,
};

/** "R$ 14.646,03" -> 14646.03; devolve null quando não há valor. */
export function valorNumero(valor: string): number | null {
  const limpo = valor.replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".");
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

function textoBusca(p: Processo): string {
  return normalizar(
    [
      p.numero,
      p.numeroDigitos,
      p.natureza,
      p.classe,
      p.orgao,
      p.tribunal,
      ...[...p.ativo.partes, ...p.passivo.partes].map((x) => `${x.nome} ${x.doc ?? ""}`),
    ].join(" "),
  );
}

/** Com valor mínimo ou máximo definido, processos sem valor informado ficam de fora. */
export function filtrar(
  lista: Triado[],
  f: Filtros,
  contatos: Record<string, ContatoProcesso> = {},
): Triado[] {
  const q = normalizar(f.busca);
  const qDigitos = f.busca.replace(/\D/g, "");
  const temFaixa = f.valorMin !== null || f.valorMax !== null;
  return lista.filter(({ processo: p }) => {
    if (f.tribunal && p.tribunal !== f.tribunal) return false;
    if (f.maxSocios !== null && p.cenario.startsWith("PJ")) {
      const qtd = contatos[p.id]?.qtdSocios;
      if (qtd === null || qtd === undefined || qtd > f.maxSocios) return false;
    }
    if (temFaixa) {
      const v = valorNumero(p.valorCausa);
      if (v === null) return false;
      if (f.valorMin !== null && v < f.valorMin) return false;
      if (f.valorMax !== null && v > f.valorMax) return false;
    }
    if (q) {
      const texto = textoBusca(p);
      const achouDigitos = qDigitos.length >= 4 && texto.replace(/\s/g, "").includes(qDigitos);
      if (!texto.includes(q) && !achouDigitos) return false;
    }
    return true;
  });
}

/** Maior renda presumida primeiro; sem renda consultada vai para o fim, mantendo a ordem original. */
export function ordenarPorRenda(
  lista: Triado[],
  contatos: Record<string, ContatoProcesso>,
): Triado[] {
  const renda = (t: Triado) => contatos[t.processo.id]?.renda ?? -1;
  return [...lista].sort((a, b) => renda(b) - renda(a));
}
