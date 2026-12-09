import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Loader2, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";

import { TelaAcesso } from "@/components/TelaAcesso";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { entrar, usuarioAtual } from "@/lib/auth.functions";

const DESCRICAO = "Acesso restrito à ferramenta de triagem de processos.";

export const Route = createFileRoute("/auth")({
  // Quem já está logado não precisa ver esta tela.
  beforeLoad: async () => {
    if (await usuarioAtual()) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Entrar · Triagem de Processos" },
      { name: "description", content: DESCRICAO },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Entrar · Triagem de Processos" },
      { property: "og:description", content: DESCRICAO },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Entrar,
});

function Entrar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const r = await entrar({ data: { email: email.trim(), senha } });
      if (r.ok) {
        await router.invalidate();
        await router.navigate({ to: "/", replace: true });
        return;
      }
      setErro(r.erro);
    } catch {
      setErro("Não foi possível conectar agora. Tente de novo.");
    }
    setEnviando(false);
  }

  return (
    <TelaAcesso subtitulo="Acesso restrito. Entre com a sua conta.">
      <form onSubmit={(e) => void onSubmit(e)} className="mt-6 space-y-4 rounded-lg border bg-card p-6 shadow-xs">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">E-mail</span>
          <Input
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={255}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Senha</span>
          <Input
            name="senha"
            type="password"
            autoComplete="current-password"
            required
            maxLength={200}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" /> : <Lock />}
          Entrar
        </Button>
      </form>
    </TelaAcesso>
  );
}
