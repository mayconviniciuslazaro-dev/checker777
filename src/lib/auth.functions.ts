import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { entrar as entrarNoServidor, sair as sairNoServidor, usuarioDaSessao } from "./auth.server";

export const entrar = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ email: z.string().min(3).max(255), senha: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data }) => entrarNoServidor(data.email, data.senha));

export const sair = createServerFn({ method: "POST" }).handler(async () => {
  await sairNoServidor();
});

export const usuarioAtual = createServerFn({ method: "GET" }).handler(async () => {
  const u = await usuarioDaSessao();
  return u ? { email: u.email } : null;
});
