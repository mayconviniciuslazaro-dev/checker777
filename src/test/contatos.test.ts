import { describe, expect, it } from "vitest";

import {
  contatoDoProcesso,
  formatarTelefone,
  interpretarCnpj,
  interpretarCpf,
  linhasContato,
  pendenciasContato,
  type Consultas,
} from "@/lib/contatos";
import { FILTROS_VAZIOS, REGRAS_PADRAO, filtrar, ordenarPorRenda, parseArquivo, triar } from "@/lib/processos";

const arquivo = (blocos: string[]) =>
  parseArquivo(
    `OAB: SP1\nTotal de processos: ${blocos.length}\n${"=".repeat(80)}\n` +
      blocos.map((b, i) => `\nPROCESSO ${i + 1}/${blocos.length}\n${"-".repeat(60)}\n${b}\n`).join(""),
  ).processos;

const proc = (numero: string, nome: string, doc: string, extra = "") =>
  `PROCESSO: ${numero}\nRequerente (Polo Ativo):\n👤 Nome: ${nome}\n💳 Doc.: ${doc}\nRequerido (Polo Passivo):\n👤 Nome: ZE\n💳 Doc.: CPF: 222.222.222-22\nDados da Ação:\n⚖️ Natureza: Cobrança\n${extra}`;

describe("telefones", () => {
  it("formata e aceita DDI", () => {
    expect(formatarTelefone("15997289392")).toBe("(15) 99728-9392");
    expect(formatarTelefone("+55 14 3333-4444")).toBe("(14) 3333-4444");
    expect(formatarTelefone("123")).toBeNull();
  });

  it("lê a resposta do CPF sem repetir números", () => {
    const r = interpretarCpf({
      success: true,
      data: {
        nome: "FULANO",
        phones: ["15997289392", "14996059407"],
        historico_telefones: [{ telefone: "15997289392" }, { telefone: "(14) 99799-4331" }],
        telefones_operadoras: [{ telefone: "14996059407" }],
        salary: { renda_presumida: 8500 },
      },
    });
    expect(r).toEqual({
      estado: "ok",
      nome: "FULANO",
      renda: 8500,
      telefones: ["(15) 99728-9392", "(14) 99605-9407", "(14) 99799-4331"],
    });
  });

  it("lê o formato real da API: body, income e telefones em vários campos", () => {
    const r = interpretarCpf({
      statusCode: 200,
      body: {
        name: "FULANO",
        income: 225,
        phones: ["15997289392", "14996059407"],
        datasus_phones: ["14:99799-4331"],
        telefones_assecc: [{ telefone: "15997289392", nome: "FULANO", uf: "SP" }],
        vivo_linhas: [{ telefone: "14996059407", status_linha: "ATIVO" }],
        serasa_completo: { telefones: [] },
      },
    });
    expect(r).toEqual({
      estado: "ok",
      nome: "FULANO",
      renda: 225,
      telefones: ["(15) 99728-9392", "(14) 99605-9407", "(14) 99799-4331"],
    });
  });

  it("lê renda em texto brasileiro e trata resposta vazia", () => {
    const r = interpretarCpf({ data: { renda: "R$ 1.225,50", phones: [] } });
    expect(r).toMatchObject({ estado: "ok", renda: 1225.5, telefones: [] });
    expect(interpretarCpf({ success: false })).toEqual({ estado: "nao_encontrado" });
  });

  it("lê a empresa e só aproveita sócio com CPF completo", () => {
    const r = interpretarCnpj({
      data: {
        razao_social: "EMPRESA LTDA",
        capital_social: 100000,
        quadro_societario: [
          { nome: "A", cpf_cnpj: "123.456.789-09" },
          { nome: "B", cpf_cnpj: "***.456.789-**" },
          { nome: "HOLDING", cpf_cnpj: "11.222.333/0001-81" },
        ],
      },
    });
    expect(r).toEqual({
      estado: "ok",
      razaoSocial: "EMPRESA LTDA",
      capitalSocial: 100000,
      socios: [
        { nome: "A", cpf: "12345678909" },
        { nome: "B", cpf: null },
        { nome: "HOLDING", cpf: null },
      ],
    });
  });
});

describe("contatos do processo", () => {
  const [pf, pj] = arquivo([
    proc("1000001-11.2020.8.26.0100", "ANA", "CPF: 111.444.777-35"),
    proc("1000002-11.2020.8.26.0100", "EMPRESA LTDA", "CNPJ: 11.222.333/0001-81"),
  ]);
  const consultas: Consultas = {
    cpfs: {
      "11144477735": { estado: "ok", nome: "ANA", renda: 3000, telefones: ["(11) 91111-1111"] },
      "12345678909": { estado: "ok", nome: "A", renda: 9000, telefones: ["(11) 92222-2222"] },
      "98765432100": { estado: "ok", nome: "C", renda: 4000, telefones: ["(11) 92222-2222", "(11) 93333-3333"] },
    },
    cnpjs: {
      "11222333000181": {
        estado: "ok",
        razaoSocial: "EMPRESA LTDA",
        capitalSocial: 50000,
        socios: [
          { nome: "A", cpf: "12345678909" },
          { nome: "C", cpf: "98765432100" },
        ],
      },
    },
  };

  it("pessoa: usa a renda e os telefones do CPF", () => {
    expect(contatoDoProcesso(pf!, consultas)).toMatchObject({
      status: "ok",
      renda: 3000,
      telefones: ["(11) 91111-1111"],
      qtdSocios: null,
    });
  });

  it("empresa: maior renda entre os sócios e telefones sem repetir", () => {
    const c = contatoDoProcesso(pj!, consultas);
    expect(c).toMatchObject({ status: "ok", renda: 9000, qtdSocios: 2 });
    expect(c.telefones).toEqual(["(11) 92222-2222", "(11) 93333-3333"]);
    expect(c.socios).toEqual([
      { nome: "A", status: "ok", telefones: ["(11) 92222-2222"] },
      { nome: "C", status: "ok", telefones: ["(11) 92222-2222", "(11) 93333-3333"] },
    ]);
  });

  it("mostra cada sócio com o seu nome e os seus telefones", () => {
    const linhas = linhasContato(contatoDoProcesso(pj!, consultas));
    expect(linhas).toContain("👥 Sócios:");
    const i = linhas.indexOf("👤 Nome -- A");
    expect(linhas[i + 1]).toBe("📞 Telefones -- (11) 92222-2222");
    expect(linhas).toContain("👤 Nome -- C");
  });

  it("sócio sem CPF completo aparece como não consultado", () => {
    const mascarado: Consultas = {
      cpfs: {},
      cnpjs: {
        "11222333000181": {
          estado: "ok",
          razaoSocial: "X",
          capitalSocial: null,
          socios: [{ nome: "B", cpf: null }],
        },
      },
    };
    expect(contatoDoProcesso(pj!, mascarado).socios).toEqual([
      { nome: "B", status: "sem_cpf", telefones: [] },
    ]);
  });

  it("empresa acima do limite não tem os sócios consultados", () => {
    const sem: Consultas = { ...consultas, cpfs: {} };
    expect(pendenciasContato([pj!], sem, 1)).toEqual({ cnpjs: [], cpfs: [] });
    expect(contatoDoProcesso(pj!, sem, 1)).toMatchObject({ status: "ok", sociosIgnorados: true, renda: null });
  });

  it("lista o que falta: o CNPJ primeiro, os sócios depois, e refaz só o que deu erro", () => {
    expect(pendenciasContato([pf!, pj!], { cpfs: {}, cnpjs: {} })).toEqual({
      cnpjs: ["11222333000181"],
      cpfs: ["11144477735"],
    });
    const parcial: Consultas = { ...consultas, cpfs: { "12345678909": { estado: "erro" } } };
    expect(pendenciasContato([pj!], parcial)).toEqual({ cnpjs: [], cpfs: ["12345678909", "98765432100"] });
    expect(pendenciasContato([pj!], parcial, 10, new Set(["CPF:12345678909"]))).toEqual({
      cnpjs: [],
      cpfs: ["98765432100"],
    });
    expect(contatoDoProcesso(pj!, parcial).status).toBe("pendente");
  });

  it("polo ativo sem documento não é consultado", () => {
    const [sem] = arquivo([proc("1000003-11.2020.8.26.0100", "SEM DOC", "")]);
    expect(contatoDoProcesso(sem!, consultas).status).toBe("sem_documento");
  });

  it("exporta renda, empresa e telefones", () => {
    const txt = linhasContato(contatoDoProcesso(pj!, consultas)).join("\n");
    expect(txt).toContain("Renda presumida");
    expect(txt).toContain("EMPRESA LTDA");
    expect(txt).toContain("(11) 92222-2222; (11) 93333-3333");
    expect(linhasContato(undefined)).toEqual([]);
  });
});

describe("ordem e filtro por contatos", () => {
  const lista = triar(
    arquivo([
      proc("1000001-11.2020.8.26.0100", "ANA", "CPF: 111.444.777-35"),
      proc("1000002-11.2020.8.26.0100", "BIA", "CPF: 529.982.247-25"),
      proc("1000003-11.2020.8.26.0100", "EMPRESA LTDA", "CNPJ: 11.222.333/0001-81"),
      proc("1000004-11.2020.8.26.0100", "SEM CONSULTA", "CPF: 390.533.447-05"),
    ]),
    REGRAS_PADRAO,
  );
  const [a, b, e, s] = lista.map((t) => t.processo.id) as [string, string, string, string];
  const mk = (renda: number | null, qtdSocios: number | null) => ({
    status: "ok" as const,
    renda,
    telefones: [],
    empresas: [],
    socios: [],
    qtdSocios,
    sociosIgnorados: false,
    doArquivo: false,
  });
  const contatos = { [a]: mk(3000, null), [b]: mk(8000, null), [e]: mk(5000, 4) };

  it("ordena da maior renda para a menor e deixa quem não tem renda por último", () => {
    expect(ordenarPorRenda(lista, contatos).map((t) => t.processo.id)).toEqual([b, e, a, s]);
  });

  it("máximo de sócios vale só para empresas já consultadas", () => {
    const ids = (max: number | null) =>
      filtrar(lista, { ...FILTROS_VAZIOS, maxSocios: max }, contatos).map((t) => t.processo.id);
    expect(ids(null)).toEqual([a, b, e, s]);
    expect(ids(3)).toEqual([a, b, s]);
    expect(ids(4)).toEqual([a, b, e, s]);
  });
});

describe("requerente repetido", () => {
  it("mantém só o processo mais antigo do mesmo requerente, por nome ou documento", () => {
    const ps = arquivo([
      proc("1000001-11.2023.8.26.0100", "MARIA SILVA", "CPF: 529.982.247-25"),
      proc("1000002-11.2019.8.26.0100", "Maria  Silva", "CPF: 111.444.777-35"),
      proc("1000003-11.2024.8.26.0100", "OUTRA", "CPF: 529.982.247-25"),
      proc("1000004-11.2022.8.26.0100", "JOAO", "CPF: 390.533.447-05"),
    ]);
    const t = triar(ps, REGRAS_PADRAO);
    expect(t.map((x) => x.grupo)).toEqual(["DUPLICADO", "PF_PF", "DUPLICADO", "PF_PF"]);
    expect(t[0]?.motivo).toContain("1000002-11.2019.8.26.0100");
  });

  it("o mais antigo que foi descartado não esconde o mais novo", () => {
    const ps = arquivo([
      proc("1000001-11.2019.8.26.0100", "MARIA SILVA", "CPF: 529.982.247-25", "📋 Classe: X"),
      proc("1000002-11.2023.8.26.0100", "MARIA SILVA", "CPF: 529.982.247-25"),
    ]);
    const t = triar(ps, REGRAS_PADRAO, {}, { [ps[0]!.id]: "encerrado" });
    expect(t.map((x) => x.grupo)).toEqual(["ENCERRADO", "PF_PF"]);
  });
});

describe("empresa com muitos sócios", () => {
  const ps = arquivo([proc("1000001-11.2020.8.26.0100", "EMPRESA LTDA", "CNPJ: 11.222.333/0001-81")]);
  const contato = (qtdSocios: number) => ({
    [ps[0]!.id]: {
      status: "ok" as const,
      renda: null,
      telefones: [],
      empresas: [],
      socios: [],
      qtdSocios,
      sociosIgnorados: false,
      doArquivo: false,
    },
  });

  it("vai para não interessantes quando passa do limite", () => {
    const t = triar(ps, REGRAS_PADRAO, {}, {}, contato(5));
    expect(t[0]?.grupo).toBe("NAO_INTERESSANTE");
    expect(t[0]?.motivo).toContain("5 sócios");
  });

  it("fica no grupo quando está no limite, ou quando ainda não foi consultada", () => {
    expect(triar(ps, REGRAS_PADRAO, {}, {}, contato(4))[0]?.grupo).toBe("PJ_PF");
    expect(triar(ps, REGRAS_PADRAO)[0]?.grupo).toBe("PJ_PF");
  });

  it("'manter mesmo assim' vale mais que o limite", () => {
    const t = triar(ps, REGRAS_PADRAO, {}, { [ps[0]!.id]: "manter" }, contato(9));
    expect(t[0]?.grupo).toBe("PJ_PF");
  });
});
