// Cria um usuário ou troca a senha dele: npm run usuario -- email@exemplo.com "senha com 10+ caracteres"
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import { usuarios } from "../src/db/schema";
import { hashSenha } from "../src/lib/senha.server";

try {
  process.loadEnvFile(".env.local");
} catch {
  // sem .env.local: usa as variáveis do ambiente
}

const [emailBruto, senha] = process.argv.slice(2);
const url = process.env["DATABASE_URL"];
if (!url) throw new Error("DATABASE_URL não configurada (.env.local)");
if (!emailBruto || !emailBruto.includes("@") || !senha) {
  throw new Error('Uso: npm run usuario -- email@exemplo.com "senha"');
}
if (senha.length < 10) throw new Error("A senha precisa ter pelo menos 10 caracteres.");

const email = emailBruto.trim().toLowerCase();
const senhaHash = await hashSenha(senha);
const db = drizzle({ client: neon(url) });
await db
  .insert(usuarios)
  .values({ email, senhaHash })
  .onConflictDoUpdate({
    target: usuarios.email,
    set: { senhaHash, falhas: 0, bloqueadoAte: null },
  });
console.log(`Usuário ${email} salvo.`);
