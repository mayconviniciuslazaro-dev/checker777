import { createMiddleware } from "@tanstack/react-start";

import { usuarioDaSessao } from "./auth.server";

export const requireSessao = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const usuario = await usuarioDaSessao();
  if (!usuario) throw new Error("Unauthorized: sessão inválida ou expirada");
  return next({ context: { usuario } });
});
