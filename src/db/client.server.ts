import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

let instancia: ReturnType<typeof criar> | undefined;

function criar(url: string) {
  return drizzle({ client: neon(url), schema });
}

export function db() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL não configurada");
  return (instancia ??= criar(url));
}
