import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, Lock, Mail } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { TelaAcesso } from "@/components/TelaAcesso";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

const DESCRICAO = "Acesso restrito à ferramenta de triagem de processos.";

export const Route = createFileRoute("/auth")({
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
  const navigate = useNavigate();
  const [modo, setModo] = useState<"entrar" | "esqueci">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Quem já está logado não precisa ver esta tela.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setInfo("");
    setEnviando(true);
    try {
      if (modo === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) setErro("E-mail ou senha incorretos.");
        else {
          await navigate({ to: "/", replace: true });
          return;
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) setErro("Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.");
        else setInfo("Se esse e-mail tiver uma conta, enviamos um link para criar uma nova senha.");
      }
    } catch {
      setErro("Não foi possível conectar agora. Tente de novo.");
    }
    setEnviando(false);
  }

  return (
    <TelaAcesso
      subtitulo={
        modo === "entrar"
          ? "Acesso restrito. Entre com a sua conta."
          : "Informe o seu e-mail para receber o link de nova senha."
      }
    >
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
        {modo === "entrar" && (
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
        )}
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        {info && (
          <p role="status" className="text-sm font-medium text-success">
            {info}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" /> : modo === "entrar" ? <Lock /> : <Mail />}
          {modo === "entrar" ? "Entrar" : "Enviar link"}
        </Button>
        <button
          type="button"
          className="block w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          onClick={() => {
            setModo(modo === "entrar" ? "esqueci" : "entrar");
            setErro("");
            setInfo("");
          }}
        >
          {modo === "entrar" ? "Esqueci minha senha" : "Voltar para a entrada"}
        </button>
      </form>

    </TelaAcesso>
  );
}
