import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { buscarCnpj, buscarCpf } from "./snoop.server";

// Só para quem está logado. Recebe apenas o CPF ou CNPJ do polo ativo, para buscar
// renda e telefones na Snoop; a chave da API nunca vai ao navegador.
export const consultarCpf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ cpf: z.string().regex(/^\d{11}$/) }).parse(d))
  .handler(async ({ data }) => buscarCpf(data.cpf));

export const consultarCnpj = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ cnpj: z.string().regex(/^\d{14}$/) }).parse(d))
  .handler(async ({ data }) => buscarCnpj(data.cnpj));
