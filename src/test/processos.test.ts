import { describe, expect, it } from "vitest";

import {
  FILTROS_VAZIOS,
  REGRAS_PADRAO,
  filtrar,
  valorNumero,
  type Filtros,
  type Triado,
  aliasTribunal,
  gerarTxt,
  parseArquivo,
  triar,
  type Andamento,
} from "@/lib/processos";

const ARQUIVO = `OAB: SP183552
Total de processos: 6
Gerado em: 2026-12-6 22
================================================================================

PROCESSO 1/6
------------------------------------------------------------
PROCESSO: 1070880-74.2019.8.26.0053
Requerente (Polo Ativo):
👤 Nome: ACS DISTRIBUIDORA LTDA
💳 Doc.: CNPJ: 07.462.759/0001-35
⚖️ Advogado: ADRIANA LOURENCO MESTRE
   OAB: 167048
Requerido (Polo Passivo):
🏢 Nome: ESTADO DE SAO PAULO
💳 Doc.: CNPJ: 46.379.400/0001-50
Dados da Ação:
⚖️ Natureza: IPVA - Imposto Sobre Propriedade de Veículos Automotores
💰 Valor da Causa: R$ 14.646,03
🗓️ Data de Início: 13/01/2021
📋 Classe: Apelação Cível
🏛️ Tribunal: Tribunal de Justiça do Estado de São Paulo
📍 Órgão Julgador: INCONSISTENTE

PROCESSO 2/6
------------------------------------------------------------
PROCESSO: 0010142-80.2025.8.26.0004
Requerente (Polo Ativo):
👤 Nome: ROMANO E ROMERO SERVICOS TECNICOS
💳 Doc.: CNPJ: 21.552.778/0001-83
Requerido (Polo Passivo):
🏢 Nome: PRISCILA PEREIRA FRANCISCHINI CORTEZ
💳 Doc.: CPF: 303.777.518-12
Dados da Ação:
⚖️ Natureza: Responsabilidade do Fornecedor

PROCESSO 3/6
------------------------------------------------------------
PROCESSO: 0008669-38.2020.8.26.0100
Requerente (Polo Ativo):
👤 Nome: VALERIA CRISTINA GOMES SILVA
⚖️ Advogado: LUCIANE GIL SERRANO KHANJAR
   OAB: 207161
Requerido (Polo Passivo):
🏢 Nome: CONSTRUTORA MENDES PEREIRA LTDA
💳 Doc.: CNPJ: 51.863.876/0001-00
Dados da Ação:
⚖️ Natureza: Compromisso

PROCESSO 4/6
------------------------------------------------------------
PROCESSO: 1079172-65.2023.8.26.0002
👤 Nome: MARIA DA CONCEICAO BATISTA
💳 CPF: 026.625.296-60
Requerente (Polo Ativo):
👤 Nome: MARIA DA CONCEICAO BATISTA
💳 Doc.: CPF: 026.625.296-60
Requerido (Polo Passivo):
🏢 Nome: RIVALDO PEREIRA DA SILVA
💳 Doc.: CPF: 875.098.907-30
🏢 Nome: MARIA IVANETE PEREIRA DE SOUZA DA SILVA
💳 Doc.: CPF: 256.900.648-31
Dados da Ação:
⚖️ Natureza: Esbulho / Turbação / Ameaça

PROCESSO 5/6
------------------------------------------------------------
PROCESSO: 1079172-65.2023.8.26.0002
Requerente (Polo Ativo):
👤 Nome: MARIA DA CONCEICAO BATISTA
💳 Doc.: CPF: 026.625.296-60
Requerido (Polo Passivo):
🏢 Nome: RIVALDO PEREIRA DA SILVA
💳 Doc.: CPF: 875.098.907-30
Dados da Ação:
⚖️ Natureza: Esbulho / Turbação / Ameaça

PROCESSO 6/6
------------------------------------------------------------
PROCESSO: 1000001-11.2022.8.26.0100
Requerente (Polo Ativo):
👤 Nome: CONDOMINIO EDIFICIO SOL
💳 Doc.: CNPJ: 11.111.111/0001-11
Requerido (Polo Passivo):
🏢 Nome: JOAO DA SILVA
💳 Doc.: CPF: 111.111.111-11
Dados da Ação:
⚖️ Natureza: Despesas Condominiais
`;

const lido = parseArquivo(ARQUIVO);
const ps = lido.processos;

describe("leitura do arquivo", () => {
  it("lê o cabeçalho e todos os processos", () => {
    expect(lido.oab).toBe("SP183552");
    expect(lido.totalInformado).toBe(6);
    expect(ps).toHaveLength(6);
    expect(ps[0]?.numero).toBe("1070880-74.2019.8.26.0053");
    expect(ps[0]?.valorCausa).toBe("R$ 14.646,03");
    expect(ps[0]?.orgao).toBe("INCONSISTENTE");
    expect(ps[3]?.passivo.partes).toHaveLength(2);
    expect(ps[3]?.ativo.partes).toHaveLength(1);
  });
});

describe("separação nos 4 cenários", () => {
  it("CNPJ x CNPJ", () => expect(ps[0]?.cenario).toBe("PJ_PJ"));
  it("CNPJ x CPF", () => expect(ps[1]?.cenario).toBe("PJ_PF"));
  it("pessoa sem documento x CNPJ vira CPF x CNPJ", () => {
    expect(ps[2]?.cenario).toBe("PF_PJ");
    expect(ps[2]?.cenarioInferido).toBe(true);
  });
  it("CPF x CPF", () => expect(ps[3]?.cenario).toBe("PF_PF"));
});

describe("triagem", () => {
  const t = triar(ps, REGRAS_PADRAO);
  it("marca o número repetido como duplicado e mantém o primeiro", () => {
    expect(t[3]?.grupo).toBe("PF_PF");
    expect(t[4]?.grupo).toBe("DUPLICADO");
  });
  it("tira processos de condomínio", () => expect(t[5]?.grupo).toBe("NAO_INTERESSANTE"));
  it("tira Inventário e Partilha e escritórios de advocacia", () => {
    const base = ps[1]!;
    const inv = { ...base, id: "x", numeroDigitos: "1", natureza: "Inventário e Partilha" };
    const adv = {
      ...base,
      id: "y",
      numeroDigitos: "2",
      passivo: { partes: [{ nome: "SILVA E SOUZA SOCIEDADE DE ADVOGADOS" }], advogados: [] },
    };
    const r = triar([inv, adv], REGRAS_PADRAO);
    expect(r.map((x) => x.grupo)).toEqual(["NAO_INTERESSANTE", "NAO_INTERESSANTE"]);
  });
  it("ignora processos cuja última movimentação é arquivamento ou baixa definitiva", () => {
    const ok = (movimento: string): Andamento => ({ estado: "ok", movimento, data: "", grau: "G1" });
    const r = triar(ps, REGRAS_PADRAO, {
      [ps[0]!.numeroDigitos]: ok("Arquivado Definitivamente"),
      [ps[1]!.numeroDigitos]: ok("Baixa Definitiva"),
      [ps[2]!.numeroDigitos]: ok("Conclusos para despacho"),
    });
    expect(r.slice(0, 3).map((x) => x.grupo)).toEqual(["ENCERRADO", "ENCERRADO", "PF_PJ"]);
  });
  it("respeita a marcação manual", () => {
    const r = triar(ps, REGRAS_PADRAO, {}, { [ps[5]!.id]: "manter", [ps[0]!.id]: "encerrado" });
    expect(r[5]?.grupo).toBe("PJ_PF");
    expect(r[0]?.grupo).toBe("ENCERRADO");
  });
});

describe("apoio", () => {
  it("descobre o tribunal pelo número", () => {
    expect(aliasTribunal("10708807420198260053")).toBe("tjsp");
    expect(aliasTribunal("123")).toBeNull();
  });
  it("exporta renumerando os processos", () => {
    const txt = gerarTxt([ps[1]!, ps[0]!]);
    expect(txt).toContain("Total de processos: 2");
    expect(txt).toContain("PROCESSO 1/2");
    expect(txt.indexOf("0010142-80")).toBeLessThan(txt.indexOf("1070880-74"));
  });
});

describe("filtros da lista", () => {
  const base = ps[0]!;
  const com = (valorCausa: string, tribunal: string, numero: string): Triado => ({
    processo: { ...base, id: numero, numero, valorCausa, tribunal },
    grupo: "PJ_PJ",
  });
  const lista = [
    com("R$ 14.646,03", "TJSP", "A"),
    com("R$ 100.000,00", "TJSP", "B"),
    com("R$ 243.187,18", "TJRS", "C"),
    com("", "TJSP", "D"),
  ];
  const ids = (f: Partial<Filtros>) =>
    filtrar(lista, { ...FILTROS_VAZIOS, ...f }).map((t) => t.processo.id);

  it("lê o valor da causa em reais", () => {
    expect(valorNumero("R$ 14.646,03")).toBe(14646.03);
    expect(valorNumero("R$ 100.000,00")).toBe(100000);
    expect(valorNumero("")).toBeNull();
  });

  it("sem filtros mantém tudo", () => {
    expect(ids({})).toEqual(["A", "B", "C", "D"]);
  });

  it("valor mínimo e máximo incluem os limites e tiram quem não tem valor", () => {
    expect(ids({ valorMin: 100000 })).toEqual(["B", "C"]);
    expect(ids({ valorMax: 100000 })).toEqual(["A", "B"]);
    expect(ids({ valorMin: 5000, valorMax: 200000 })).toEqual(["A", "B"]);
  });

  it("filtra por tribunal e por busca livre", () => {
    expect(ids({ tribunal: "TJRS" })).toEqual(["C"]);
    expect(ids({ busca: "acs distribuidora" })).toEqual(["A", "B", "C", "D"]);
    expect(ids({ busca: "nome que nao existe" })).toEqual([]);
    expect(ids({ busca: "07.462.759/0001-35" })).toEqual(["A", "B", "C", "D"]);
  });
});
