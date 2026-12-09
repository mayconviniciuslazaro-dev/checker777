import { createHash, randomBytes } from "node:crypto";

import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { and, eq, gt, lt, sql } from "drizzle-orm";

import { db } from "@/db/client.server";
import { sessoes, usuarios } from "@/db/schema";

import { conferirSenha, hashSenha } from "./senha.server";

const COOKIE = "sessao";
const DIAS_SESSAO = 7;
const MAX_FALHAS = 5;
const MINUTOS_BLOQUEIO = 15;

export interface Usuario {
  id: string;
  email: string;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const opcoesCookie = () =>
  ({
    httpOnly: true,
    secure: process.env["NODE_ENV"] === "production",
    sameSite: "lax",
    path: "/",
  }) as const;

// Compara com um hash falso quando o e-mail não existe, para o tempo de resposta não revelar isso.
let hashFalso: Promise<string> | undefined;

export async function entrar(
  emailBruto: string,
  senha: string,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const email = emailBruto.trim().toLowerCase();
  const [u] = await db().select().from(usuarios).where(eq(usuarios.email, email)).limit(1);

  if (u?.bloqueadoAte && u.bloqueadoAte > new Date()) {
    return { ok: false, erro: "Muitas tentativas erradas. Tente de novo em alguns minutos." };
  }

  hashFalso ??= hashSenha(randomBytes(8).toString("hex"));
  const correta = await conferirSenha(senha, u?.senhaHash ?? (await hashFalso));
  if (!u || !correta) {
    if (u) {
      const limite = sql.raw(String(MAX_FALHAS));
      const minutos = sql.raw(String(MINUTOS_BLOQUEIO));
      await db()
        .update(usuarios)
        .set({
          falhas: sql`CASE WHEN ${usuarios.falhas} + 1 >= ${limite} THEN 0 ELSE ${usuarios.falhas} + 1 END`,
          bloqueadoAte: sql`CASE WHEN ${usuarios.falhas} + 1 >= ${limite} THEN now() + interval '${minutos} minutes' ELSE ${usuarios.bloqueadoAte} END`,
        })
        .where(eq(usuarios.id, u.id));
    }
    return { ok: false, erro: "E-mail ou senha incorretos." };
  }

  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(Date.now() + DIAS_SESSAO * 86_400_000);
  await db().update(usuarios).set({ falhas: 0, bloqueadoAte: null }).where(eq(usuarios.id, u.id));
  await db().delete(sessoes).where(lt(sessoes.expiraEm, new Date()));
  await db().insert(sessoes).values({ id: hashToken(token), usuarioId: u.id, expiraEm });
  setCookie(COOKIE, token, { ...opcoesCookie(), maxAge: DIAS_SESSAO * 86_400 });
  return { ok: true };
}

export async function sair(): Promise<void> {
  const token = getCookie(COOKIE);
  if (token) await db().delete(sessoes).where(eq(sessoes.id, hashToken(token)));
  deleteCookie(COOKIE, opcoesCookie());
}

export async function usuarioDaSessao(): Promise<Usuario | null> {
  const token = getCookie(COOKIE);
  if (!token) return null;
  const [r] = await db()
    .select({ id: usuarios.id, email: usuarios.email })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.id, hashToken(token)), gt(sessoes.expiraEm, new Date())))
    .limit(1);
  return r ?? null;
}
