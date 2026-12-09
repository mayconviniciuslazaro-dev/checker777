import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSessao } from "./sessao-middleware";

import { buscarUltimoMovimento } from "./datajud.server";

// Só para quem está logado. Recebe apenas o número do processo (dado público);
// nenhum dado das partes sai do navegador.
export const consultarAndamento = createServerFn({ method: "POST" })
  .middleware([requireSessao])
  .inputValidator((d) => z.object({ numero: z.string().regex(/^\d{20}$/) }).parse(d))
  .handler(async ({ data }) => buscarUltimoMovimento(data.numero));
