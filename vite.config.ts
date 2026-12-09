import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  // As funções de servidor leem process.env; o Vite só expõe as variáveis VITE_* ao código.
  for (const [chave, valor] of Object.entries(loadEnv(mode, process.cwd(), ""))) {
    process.env[chave] ??= valor;
  }

  return {
    resolve: { tsconfigPaths: true },
    plugins: [
      // Usa src/server.ts (o tratamento de erro de SSR) como entrada do servidor.
      tanstackStart({ server: { entry: "server" } }),
      // Na Vercel o Nitro detecta o ambiente sozinho e gera .vercel/output.
      ...(command === "build" ? [nitro()] : []),
      viteReact(),
      tailwindcss(),
    ],
  };
});
