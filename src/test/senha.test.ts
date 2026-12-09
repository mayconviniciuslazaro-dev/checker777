import { describe, expect, it } from "vitest";

import { conferirSenha, hashSenha } from "@/lib/senha.server";

describe("senha", () => {
  it("confere a senha certa e recusa a errada", async () => {
    const hash = await hashSenha("uma senha longa 123");
    expect(hash).not.toContain("uma senha");
    expect(await conferirSenha("uma senha longa 123", hash)).toBe(true);
    expect(await conferirSenha("outra senha", hash)).toBe(false);
  });

  it("gera um hash diferente a cada vez e recusa hash inválido", async () => {
    expect(await hashSenha("x")).not.toBe(await hashSenha("x"));
    expect(await conferirSenha("x", "lixo")).toBe(false);
  });
});
