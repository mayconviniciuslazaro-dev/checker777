import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { KeyRound, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { TelaAcesso } from "@/components/TelaAcesso";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha · Triagem de Processos" },
      { name: "description", content: "Crie uma nova senha para a sua conta." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nova senha · Triagem de Processos" },
      { property: "og:description", content: "Crie uma nova senha para a sua conta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NovaSenha,
});

function NovaSenha() {
  const navigate = useNavigate();
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (senha !== confirma) return setErro("As duas senhas não são iguais.");
    setEnviando(true);
    // O link do e-mail já abre uma sessão de recuperação; sem ela a troca é recusada.
    const { error } = await supabase.auth.updateUser({ password: senha });
    if (error) {
      setErro("Não foi possível trocar a senha. O link pode ter expirado: peça um novo em \"Esqueci minha senha\".");
      setEnviando(false);
      return;
    }
    await navigate({ to: "/", replace: true });
  }

  return (
    <TelaAcesso subtitulo="Crie uma nova senha para a sua conta.">
      <form onSubmit={(e) => void onSubmit(e)} className="mt-6 space-y-4 rounded-lg border bg-card p-6 shadow-xs">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Nova senha</span>
          <Input
            type="password"
            autoComplete="new-password"
            required
            maxLength={200}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Repita a nova senha</span>
          <Input
            type="password"
            autoComplete="new-password"
            required
            maxLength={200}
            value={confirma}
            onChange={(e) => setConfirma(e.target.value)}
          />
        </label>
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" /> : <KeyRound />} Salvar nova senha
        </Button>
      </form>
    </TelaAcesso>
  );
}
