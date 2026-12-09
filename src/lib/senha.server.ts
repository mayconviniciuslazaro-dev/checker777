import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const TAMANHO = 64;
const PARAMS = { N: 16384, r: 8, p: 1 };

const derivar = (senha: string, sal: Buffer) =>
  new Promise<Buffer>((ok, erro) =>
    scrypt(senha, sal, TAMANHO, PARAMS, (e, chave) => (e ? erro(e) : ok(chave))),
  );

export async function hashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal);
  return `scrypt$${sal.toString("base64")}$${chave.toString("base64")}`;
}

export async function conferirSenha(senha: string, hash: string): Promise<boolean> {
  const [tipo, sal, chave] = hash.split("$");
  if (tipo !== "scrypt" || !sal || !chave) return false;
  const esperado = Buffer.from(chave, "base64");
  const obtido = await derivar(senha, Buffer.from(sal, "base64"));
  return esperado.length === obtido.length && timingSafeEqual(esperado, obtido);
}
