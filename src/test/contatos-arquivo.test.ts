import { describe, expect, it } from "vitest";

import { contatoDoProcesso, linhasContato, pendenciasContato } from "@/lib/contatos";
import { parseArquivo } from "@/lib/processos";

const bloco = (numero: string, previo: string) =>
  `PROCESSO: ${numero}
👤 Nome: ANA
💳 CPF: 111.444.777-35
🎂 Data Nascimento: 01/01/1980 (IDADE: 46)
${previo}

Requerente (Polo Ativo):
👤 Nome: ANA
💳 Doc.: CPF: 111.444.777-35

Requerido (Polo Passivo):
🏢 Nome: ZE
💳 Doc.: CPF: 222.222.222-22

Dados da Ação:
⚖️ Natureza: Cobrança
`;

const arquivo = (blocos: string[]) =>
  parseArquivo(
    `OAB: RJ1\nTotal de processos: ${blocos.length}\n${"=".repeat(80)}\n` +
      blocos.map((b, i) => `\nPROCESSO ${i + 1}/${blocos.length}\n${"-".repeat(60)}\n${b}\n`).join(""),
  ).processos;

const vazio = { cpfs: {}, cnpjs: {} };

describe("contatos que já vêm no arquivo", () => {
  const [comTel, semTel] = arquivo([
    bloco(
      "1000001-11.2020.8.26.0100",
      "💰 Renda Presumida: 2848\n📞 Telefones: 21971291858, 21968202156, 21971291858",
    ),
    bloco("1000002-11.2020.8.26.0100", "💰 Renda Presumida: 1185"),
  ]);

  it("lê CPF, renda e telefones sem repetir números", () => {
    expect(comTel!.contatoArquivo).toEqual({
      cpf: "11144477735",
      renda: 2848,
      telefones: ["(21) 97129-1858", "(21) 96820-2156"],
    });
    expect(semTel!.contatoArquivo).toMatchObject({ renda: 1185, telefones: [] });
  });

  it("usa os contatos do arquivo e não manda consultar", () => {
    const c = contatoDoProcesso(comTel!, vazio);
    expect(c).toMatchObject({ status: "ok", renda: 2848, doArquivo: true });
    expect(c.telefones).toHaveLength(2);
    expect(pendenciasContato([comTel!], vazio)).toEqual({ cnpjs: [], cpfs: [] });
    expect(linhasContato(c)).toEqual([]);
  });

  it("sem telefone no arquivo, consulta e mantém a renda do arquivo", () => {
    expect(pendenciasContato([semTel!], vazio).cpfs).toEqual(["11144477735"]);
    expect(contatoDoProcesso(semTel!, vazio)).toMatchObject({ status: "pendente", renda: 1185 });
    const depois = contatoDoProcesso(semTel!, {
      cpfs: { "11144477735": { estado: "ok", nome: "ANA", renda: 900, telefones: ["(11) 91111-1111"] } },
      cnpjs: {},
    });
    expect(depois).toMatchObject({
      status: "ok",
      renda: 1185,
      doArquivo: false,
      telefones: ["(11) 91111-1111"],
    });
  });
});
