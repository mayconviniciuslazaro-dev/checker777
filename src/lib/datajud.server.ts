import { z } from "zod";

import { aliasTribunal, type Andamento } from "./processos";

// Chave pública divulgada pelo CNJ para a API Pública do DataJud (não é segredo).
const CHAVE_PUBLICA = "cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";

const Resposta = z.object({
  hits: z.object({
    hits: z.array(
      z.object({
        _source: z.object({
          grau: z.string().optional(),
          movimentos: z
            .array(z.object({ nome: z.string(), dataHora: z.string() }))
            .optional(),
        }),
      }),
    ),
  }),
});

export async function buscarUltimoMovimento(numero: string): Promise<Andamento> {
  const alias = aliasTribunal(numero);
  if (!alias) return { estado: "sem_suporte" };
  try {
    const r = await fetch(`https://api-publica.datajud.cnj.jus.br/api_publica_${alias}/_search`, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${CHAVE_PUBLICA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        size: 10,
        _source: ["grau", "movimentos.nome", "movimentos.dataHora"],
        query: { match: { numeroProcesso: numero } },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!r.ok) {
      console.error(`DataJud ${alias} respondeu ${r.status}`);
      return { estado: "erro" };
    }
    const json = Resposta.parse(await r.json());
    let melhor: { nome: string; dataHora: string; grau: string; t: number } | null = null;
    for (const hit of json.hits.hits) {
      for (const m of hit._source.movimentos ?? []) {
        const t = Date.parse(m.dataHora);
        if (Number.isNaN(t)) continue;
        if (!melhor || t > melhor.t) melhor = { ...m, grau: hit._source.grau ?? "", t };
      }
    }
    if (!melhor) return { estado: "nao_encontrado" };
    return { estado: "ok", movimento: melhor.nome, data: melhor.dataHora, grau: melhor.grau };
  } catch (e) {
    console.error("Falha ao consultar o DataJud", e);
    return { estado: "erro" };
  }
}
