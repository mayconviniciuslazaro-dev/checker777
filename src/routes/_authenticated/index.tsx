import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, Loader2, LogOut, Phone, Scale, Search, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { ProcessoCard } from "@/components/ProcessoCard";
import { RegrasSheet } from "@/components/RegrasSheet";
import { TemaToggle } from "@/components/TemaToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CONSULTAS_VAZIAS,
  contatoDoProcesso,
  pendenciasContato,
  type Consultas,
  type ContatoProcesso,
} from "@/lib/contatos";
import { consultarAndamento } from "@/lib/datajud.functions";
import { sair } from "@/lib/auth.functions";
import {
  FILTROS_VAZIOS,
  REGRAS_PADRAO,
  filtrar,
  gerarTxt,
  ordenarPorRenda,
  parseArquivo,
  triar,
  type Andamento,
  type Filtros,
  type Grupo,
  type MarcaManual,
  type Processo,
  type Regras,
} from "@/lib/processos";
import { consultarCnpj, consultarCpf } from "@/lib/snoop.functions";
import { cn } from "@/lib/utils";

const DESCRICAO =
  "Separe processos em Empresa × Empresa, Empresa × Pessoa, Pessoa × Empresa e Pessoa × Pessoa, tire duplicados e exporte cada grupo.";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Checker 777" },
      { name: "description", content: DESCRICAO },
      { property: "og:title", content: "Checker 777" },
      { property: "og:description", content: DESCRICAO },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const GRUPOS: { id: Grupo; titulo: string; sub: string; arquivo: string }[] = [
  { id: "PJ_PJ", titulo: "Empresa × Empresa", sub: "CNPJ × CNPJ", arquivo: "empresa-x-empresa" },
  { id: "PJ_PF", titulo: "Empresa × Pessoa", sub: "CNPJ × CPF", arquivo: "empresa-x-pessoa" },
  { id: "PF_PJ", titulo: "Pessoa × Empresa", sub: "CPF × CNPJ", arquivo: "pessoa-x-empresa" },
  { id: "PF_PF", titulo: "Pessoa × Pessoa", sub: "CPF × CPF", arquivo: "pessoa-x-pessoa" },
  { id: "NAO_INTERESSANTE", titulo: "Não interessantes", sub: "pelas regras", arquivo: "nao-interessantes" },
  { id: "ENCERRADO", titulo: "Encerrados", sub: "arquivados / baixados", arquivo: "encerrados" },
  { id: "DUPLICADO", titulo: "Duplicados", sub: "número ou requerente repetido", arquivo: "duplicados" },
];
const APROVEITAVEIS = new Set<Grupo>(["PJ_PJ", "PJ_PF", "PF_PJ", "PF_PF"]);
const CHAVE_REGRAS = "triagem-regras-v1";
const POR_PAGINA = 60;

async function lerTexto(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}

function baixar(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Index() {
  const [processos, setProcessos] = useState<Processo[]>([]);
  const [arquivos, setArquivos] = useState<{ nome: string; lidos: number; informado: number | null }[]>([]);
  const [regras, setRegras] = useState<Regras>(REGRAS_PADRAO);
  const [andamentos, setAndamentos] = useState<Record<string, Andamento>>({});
  const [manual, setManual] = useState<Record<string, MarcaManual>>({});
  const [aba, setAba] = useState<Grupo>("PJ_PJ");
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [consulta, setConsulta] = useState<{ feitos: number; total: number } | null>(null);
  const [consultas, setConsultas] = useState<Consultas>(CONSULTAS_VAZIAS);
  const [buscaContatos, setBuscaContatos] = useState<{ feitos: number; total: number } | null>(null);
  const [avisoContatos, setAvisoContatos] = useState("");
  const pararRef = useRef(false);
  const pararContatosRef = useRef(false);
  const contadorRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const consultar = useServerFn(consultarAndamento);
  const buscarCpf = useServerFn(consultarCpf);
  const buscarCnpj = useServerFn(consultarCnpj);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function sairDaConta() {
    pararRef.current = true;
    pararContatosRef.current = true;
    await queryClient.cancelQueries();
    queryClient.clear();
    await sair();
    await navigate({ to: "/auth", replace: true });
  }

  useEffect(() => {
    try {
      const salvo = localStorage.getItem(CHAVE_REGRAS);
      if (salvo) setRegras({ ...REGRAS_PADRAO, ...(JSON.parse(salvo) as Partial<Regras>) });
    } catch {
      // regras salvas inválidas: segue com o padrão
    }
  }, []);

  const salvarRegras = (r: Regras) => {
    setRegras(r);
    localStorage.setItem(CHAVE_REGRAS, JSON.stringify(r));
  };

  async function carregar(files: FileList | File[]) {
    const novos: Processo[] = [];
    const infos: typeof arquivos = [];
    for (const file of Array.from(files)) {
      const lido = parseArquivo(await lerTexto(file), file.name, `f${++contadorRef.current}`);
      novos.push(...lido.processos);
      infos.push({ nome: file.name, lidos: lido.processos.length, informado: lido.totalInformado });
    }
    if (novos.length === 0) {
      setAviso("Nenhum processo foi reconhecido nesse arquivo. Confira se é o TXT no formato de sempre.");
      return;
    }
    setAviso("");
    setProcessos((p) => [...p, ...novos]);
    setArquivos((a) => [...a, ...infos]);
  }

  // Sócios só são consultados em empresas que não passam do limite da regra (nem do filtro).
  const limiteSocios = Math.min(regras.maxSocios, filtros.maxSocios ?? Infinity);
  const contatos = useMemo(() => {
    const m: Record<string, ContatoProcesso> = {};
    for (const p of processos) m[p.id] = contatoDoProcesso(p, consultas, limiteSocios);
    return m;
  }, [processos, consultas, limiteSocios]);

  const triados = useMemo(
    () => triar(processos, regras, andamentos, manual, contatos),
    [processos, regras, andamentos, manual, contatos],
  );
  const contagem = useMemo(() => {
    const c = {} as Record<Grupo, number>;
    for (const g of GRUPOS) c[g.id] = 0;
    for (const t of triados) c[t.grupo]++;
    return c;
  }, [triados]);

  const filtrados = useMemo(
    () => ordenarPorRenda(filtrar(triados, filtros, contatos), contatos),
    [triados, filtros, contatos],
  );
  const daAba = useMemo(() => triados.filter((t) => t.grupo === aba), [triados, aba]);
  const visiveis = useMemo(() => filtrados.filter((t) => t.grupo === aba), [filtrados, aba]);
  const tribunais = useMemo(
    () => [...new Set(processos.map((p) => p.tribunal).filter(Boolean))].sort(),
    [processos],
  );
  const temFiltro =
    filtros.busca !== "" ||
    filtros.valorMin !== null ||
    filtros.valorMax !== null ||
    filtros.tribunal !== "" ||
    filtros.maxSocios !== null;
  const numero = (v: string): number | null => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Number(v));

  useEffect(() => setLimite(POR_PAGINA), [aba, filtros]);

  const pendentes = triados.filter((t) => {
    if (!APROVEITAVEIS.has(t.grupo) || t.processo.numeroDigitos.length !== 20) return false;
    const a = andamentos[t.processo.numeroDigitos];
    return !a || a.estado === "erro";
  });
  const semResposta = Object.values(andamentos).filter((a) => a.estado === "erro").length;

  // Só o grupo aberto, com os filtros da lista; o filtro de sócios não vale aqui porque depende da consulta.
  const alvos = useMemo(
    () =>
      APROVEITAVEIS.has(aba)
        ? filtrar(triados, { ...filtros, maxSocios: null }, contatos)
            .filter((t) => t.grupo === aba)
            .map((t) => t.processo)
        : [],
    [triados, filtros, contatos, aba],
  );
  const faltaContato = useMemo(() => {
    const f = pendenciasContato(alvos, consultas, limiteSocios);
    return f.cnpjs.length + f.cpfs.length;
  }, [alvos, consultas, limiteSocios]);
  const semContato = alvos.filter((p) => contatos[p.id]?.status === "sem_retorno").length;
  const comContatoNoArquivo = alvos.filter((p) => contatos[p.id]?.doArquivo).length;

  async function buscarContatos() {
    pararContatosRef.current = false;
    setAvisoContatos("");
    const atual: Consultas = { cpfs: { ...consultas.cpfs }, cnpjs: { ...consultas.cnpjs } };
    const tentados = new Set<string>();
    let semAcesso = false;
    let feitos = 0;
    let total = 0;
    setBuscaContatos({ feitos, total });
    // Cada rodada consulta o que falta; os CPFs dos sócios só aparecem depois dos CNPJs.
    while (!pararContatosRef.current && !semAcesso) {
      const f = pendenciasContato(alvos, atual, limiteSocios, tentados);
      const fila = [
        ...f.cnpjs.map((doc) => ({ tipo: "CNPJ" as const, doc })),
        ...f.cpfs.map((doc) => ({ tipo: "CPF" as const, doc })),
      ];
      if (fila.length === 0) break;
      total += fila.length;
      setBuscaContatos({ feitos, total });
      let i = 0;
      const trabalhador = async () => {
        while (!pararContatosRef.current && !semAcesso) {
          const item = fila[i++];
          if (!item) return;
          tentados.add(`${item.tipo}:${item.doc}`);
          if (item.tipo === "CPF") {
            const r = await buscarCpf({ data: { cpf: item.doc } }).catch(() => ({ estado: "erro" }) as const);
            if (r.estado === "sem_acesso") semAcesso = true;
            atual.cpfs[item.doc] = r;
            setConsultas((c) => ({ ...c, cpfs: { ...c.cpfs, [item.doc]: r } }));
          } else {
            const r = await buscarCnpj({ data: { cnpj: item.doc } }).catch(() => ({ estado: "erro" }) as const);
            if (r.estado === "sem_acesso") semAcesso = true;
            atual.cnpjs[item.doc] = r;
            setConsultas((c) => ({ ...c, cnpjs: { ...c.cnpjs, [item.doc]: r } }));
          }
          feitos++;
          setBuscaContatos({ feitos, total });
        }
      };
      await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
    }
    setBuscaContatos(null);
    if (semAcesso) {
      setAvisoContatos(
        "A consulta de contatos foi recusada: confira a chave da API (SNOOP_API_KEY) e o saldo de créditos.",
      );
    }
  }

  async function verificarAndamentos() {
    const fila = pendentes.map((t) => t.processo.numeroDigitos);
    if (fila.length === 0) return;
    pararRef.current = false;
    setConsulta({ feitos: 0, total: fila.length });
    let i = 0;
    const trabalhador = async () => {
      while (!pararRef.current) {
        const numero = fila[i++];
        if (!numero) return;
        let resultado: Andamento;
        try {
          resultado = await consultar({ data: { numero } });
        } catch {
          resultado = { estado: "erro" };
        }
        setAndamentos((a) => ({ ...a, [numero]: resultado }));
        setConsulta((c) => (c ? { ...c, feitos: c.feitos + 1 } : c));
      }
    };
    await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
    setConsulta(null);
  }

  const marcar = (id: string, marca: MarcaManual | null) =>
    setManual((m) => {
      const novo = { ...m };
      if (marca) novo[id] = marca;
      else delete novo[id];
      return novo;
    });

  const limpar = () => {
    pararRef.current = true;
    pararContatosRef.current = true;
    setProcessos([]);
    setArquivos([]);
    setAndamentos({});
    setManual({});
    setConsultas(CONSULTAS_VAZIAS);
    setAvisoContatos("");
    setFiltros(FILTROS_VAZIOS);
    setAviso("");
  };

  const grupoAtual = GRUPOS.find((g) => g.id === aba) ?? GRUPOS[0]!;
  const totalAproveitavel = filtrados.filter((t) => APROVEITAVEIS.has(t.grupo)).length;
  const temDados = processos.length > 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-header text-header-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-md bg-gold text-header">
              <Scale className="size-5" />
            </span>
            <div>
              <h1 className="font-display text-2xl leading-none font-semibold">Checker 777</h1>
              <p className="mt-1 text-sm text-header-foreground/70">
                Separe, filtre e exporte os processos recebidos
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="flex items-center gap-1.5 text-xs text-header-foreground/80">
              <ShieldCheck className="size-4 text-gold" />
              Os arquivos são lidos neste computador
            </p>
            <TemaToggle className="text-header-foreground hover:bg-header-foreground/10 hover:text-header-foreground" />
            <Button
              variant="ghost"
              size="sm"
              className="text-header-foreground hover:bg-header-foreground/10 hover:text-header-foreground"
              onClick={() => void sairDaConta()}
            >
              <LogOut /> Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastando(false);
            void carregar(e.dataTransfer.files);
          }}
          className={cn(
            "rounded-lg border-2 border-dashed bg-card text-center transition-colors",
            temDados ? "p-4" : "p-10 sm:p-14",
            arrastando ? "border-gold bg-accent" : "border-input",
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".txt,text/plain"
            multiple
            className="sr-only"
            aria-label="Selecionar arquivos TXT"
            onChange={(e) => {
              if (e.target.files) void carregar(e.target.files);
              e.target.value = "";
            }}
          />
          {!temDados && (
            <>
              <FileText className="mx-auto size-10 text-gold" />
              <h2 className="mt-3 font-display text-2xl font-semibold">Arraste os arquivos TXT aqui</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
                Pode soltar vários de uma vez. A ferramenta separa nos 4 cenários, tira duplicados e
                os processos que não interessam ao escritório.
              </p>
            </>
          )}
          <div className={cn("flex flex-wrap items-center justify-center gap-2", !temDados && "mt-5")}>
            <Button onClick={() => inputRef.current?.click()}>
              <Upload /> {temDados ? "Adicionar arquivos" : "Selecionar arquivos"}
            </Button>
            {temDados && (
              <>
                <span className="text-sm text-muted-foreground">
                  {arquivos.length} arquivo{arquivos.length > 1 ? "s" : ""} · {processos.length}{" "}
                  processos lidos
                </span>
                <Button variant="ghost" onClick={limpar}>
                  <Trash2 /> Limpar tudo
                </Button>
              </>
            )}
          </div>
          {arquivos
            .filter((a) => a.informado !== null && a.informado !== a.lidos)
            .map((a) => (
              <p key={a.nome} className="mt-2 text-xs font-medium text-destructive">
                {a.nome}: o cabeçalho informa {a.informado} processos, mas foram lidos {a.lidos}.
              </p>
            ))}
          {aviso && <p className="mt-3 text-sm font-medium text-destructive">{aviso}</p>}
        </section>

        {temDados && (
          <>
            <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold">Processo ativo?</h2>
                <p className="text-sm text-muted-foreground">
                  Consulta a última movimentação na base pública do CNJ, enviando apenas o número do
                  processo. Essa base costuma ser lenta e às vezes não responde; nesse caso use
                  "Marcar encerrado" no processo.
                </p>
                {consulta && (
                  <p className="mt-2 text-sm font-medium" role="status">
                    Consultando… {consulta.feitos} de {consulta.total}
                  </p>
                )}
                {!consulta && semResposta > 0 && (
                  <p className="mt-2 text-sm font-medium text-destructive">
                    {semResposta} processo{semResposta > 1 ? "s" : ""} sem resposta do CNJ. Tente de
                    novo mais tarde.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {consulta ? (
                  <Button variant="outline" onClick={() => (pararRef.current = true)}>
                    <Loader2 className="animate-spin" /> Parar
                  </Button>
                ) : (
                  <Button onClick={() => void verificarAndamentos()} disabled={pendentes.length === 0}>
                    <Search /> Verificar andamento ({pendentes.length})
                  </Button>
                )}
                <RegrasSheet regras={regras} onSalvar={salvarRegras} />
              </div>
            </section>

            <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold">Contatos e renda</h2>
                <p className="text-sm text-muted-foreground">
                  Consulta a renda presumida e os telefones do polo ativo (dos sócios, quando for empresa),
                  só dos processos do grupo aberto e com os filtros aplicados. Empresa com mais de{" "}
                  {regras.maxSocios} sócios vai para "Não interessantes". Só o CPF/CNPJ do requerente é
                  enviado ao serviço de consulta, e a lista passa a ser ordenada da maior para a menor
                  renda.
                </p>
                {buscaContatos && (
                  <p className="mt-2 text-sm font-medium" role="status">
                    Consultando… {buscaContatos.feitos} de {buscaContatos.total}
                  </p>
                )}
                {comContatoNoArquivo > 0 && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {comContatoNoArquivo} processo{comContatoNoArquivo > 1 ? "s" : ""} deste grupo já
                    {comContatoNoArquivo > 1 ? " trazem" : " traz"} telefones no arquivo e não entra
                    {comContatoNoArquivo > 1 ? "m" : ""} na consulta.
                  </p>
                )}
                {!buscaContatos && semContato > 0 && (
                  <p className="mt-2 text-sm font-medium text-destructive">
                    {semContato} processo{semContato > 1 ? "s" : ""} sem retorno da consulta.
                  </p>
                )}
                {avisoContatos && <p className="mt-2 text-sm font-medium text-destructive">{avisoContatos}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {buscaContatos ? (
                  <Button variant="outline" onClick={() => (pararContatosRef.current = true)}>
                    <Loader2 className="animate-spin" /> Parar
                  </Button>
                ) : (
                  <Button onClick={() => void buscarContatos()} disabled={faltaContato === 0}>
                    <Phone /> Buscar contatos ({faltaContato})
                  </Button>
                )}
              </div>
            </section>

            <nav aria-label="Grupos" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {GRUPOS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={aba === g.id}
                  onClick={() => setAba(g.id)}
                  className={cn(
                    "rounded-lg border p-3 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden",
                    aba === g.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card hover:bg-accent",
                    !APROVEITAVEIS.has(g.id) && aba !== g.id && "bg-muted",
                  )}
                >
                  <span className="block font-display text-2xl leading-none font-semibold">
                    {contagem[g.id]}
                  </span>
                  <span className="mt-1.5 block text-sm leading-tight font-medium">{g.titulo}</span>
                  <span
                    className={cn(
                      "block text-[11px]",
                      aba === g.id ? "text-primary-foreground/70" : "text-muted-foreground",
                    )}
                  >
                    {g.sub}
                  </span>
                </button>
              ))}
            </nav>

            <section className="space-y-3">
              <div className="rounded-lg border bg-card p-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)]">
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">Busca livre</span>
                    <span className="relative block">
                      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={filtros.busca}
                        onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
                        placeholder="nº, nome, CPF/CNPJ, natureza…"
                        className="pl-9"
                      />
                    </span>
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">Valor da causa mín. (R$)</span>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      placeholder="0"
                      value={filtros.valorMin ?? ""}
                      onChange={(e) => setFiltros((f) => ({ ...f, valorMin: numero(e.target.value) }))}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">Valor da causa máx. (R$)</span>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      placeholder="sem limite"
                      value={filtros.valorMax ?? ""}
                      onChange={(e) => setFiltros((f) => ({ ...f, valorMax: numero(e.target.value) }))}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">Tribunal</span>
                    <select
                      value={filtros.tribunal}
                      onChange={(e) => setFiltros((f) => ({ ...f, tribunal: e.target.value }))}
                      className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden dark:bg-card"
                    >
                      <option value="">Todos</option>
                      {tribunais.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-muted-foreground">Máx. de sócios (empresas)</span>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      placeholder="sem limite"
                      value={filtros.maxSocios ?? ""}
                      onChange={(e) => setFiltros((f) => ({ ...f, maxSocios: numero(e.target.value) }))}
                    />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground" role="status">
                    {temFiltro
                      ? `Mostrando ${visiveis.length} de ${daAba.length} neste grupo. Com valor mínimo ou máximo, processos sem valor informado ficam de fora${filtros.maxSocios !== null ? "; com máximo de sócios, empresas ainda não consultadas também" : ""}.`
                      : "Os filtros valem para a lista e para a exportação; os números dos grupos acima continuam completos."}
                  </p>
                  {temFiltro && (
                    <Button variant="ghost" size="sm" onClick={() => setFiltros(FILTROS_VAZIOS)}>
                      <X /> Limpar filtros
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    disabled={visiveis.length === 0}
                    onClick={() =>
                      baixar(
                        `processos-${grupoAtual.arquivo}.txt`,
                        gerarTxt(
                          visiveis.map((t) => t.processo),
                          new Date(),
                          contatos,
                        ),
                      )
                    }
                  >
                    <Download /> Exportar {grupoAtual.titulo} ({visiveis.length})
                  </Button>
                  <Button
                    disabled={totalAproveitavel === 0}
                    onClick={() => {
                      for (const g of GRUPOS) {
                        if (!APROVEITAVEIS.has(g.id)) continue;
                        const lista = filtrados.filter((t) => t.grupo === g.id).map((t) => t.processo);
                        if (lista.length === 0) continue;
                        baixar(`processos-${g.arquivo}.txt`, gerarTxt(lista, new Date(), contatos));
                      }
                    }}
                  >
                    <Download /> Exportar os 4 grupos ({totalAproveitavel})
                  </Button>
              </div>

              {visiveis.length === 0 ? (
                <p className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
                  {temFiltro ? "Nenhum processo encontrado com esses filtros." : "Nenhum processo neste grupo."}
                </p>
              ) : (
                <div className="space-y-3">
                  {visiveis.slice(0, limite).map((t) => (
                    <ProcessoCard
                      key={t.processo.id}
                      item={t}
                      andamento={andamentos[t.processo.numeroDigitos]}
                      contato={contatos[t.processo.id]}
                      marca={manual[t.processo.id]}
                      onMarcar={(m) => marcar(t.processo.id, m)}
                    />
                  ))}
                  {visiveis.length > limite && (
                    <div className="text-center">
                      <Button variant="outline" onClick={() => setLimite((l) => l + POR_PAGINA)}>
                        Mostrar mais ({visiveis.length - limite} restantes)
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
