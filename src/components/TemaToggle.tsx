import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

export const CHAVE_TEMA = "triagem-tema";
// Roda antes da página aparecer, para não piscar no tema errado.
export const SCRIPT_TEMA = `try{if(localStorage.getItem("${CHAVE_TEMA}")==="escuro")document.documentElement.classList.add("dark")}catch(e){}`;

export function TemaToggle({ className }: { className?: string }) {
  const [escuro, setEscuro] = useState(false);

  useEffect(() => {
    setEscuro(document.documentElement.classList.contains("dark"));
  }, []);

  const alternar = () => {
    const novo = !escuro;
    document.documentElement.classList.toggle("dark", novo);
    try {
      localStorage.setItem(CHAVE_TEMA, novo ? "escuro" : "claro");
    } catch {
      // sem armazenamento: o tema vale só para esta visita
    }
    setEscuro(novo);
  };

  return (
    <Button variant="ghost" size="sm" onClick={alternar} aria-pressed={escuro} {...(className ? { className } : {})}>
      {escuro ? <Sun /> : <Moon />}
      {escuro ? "Tema claro" : "Tema escuro"}
    </Button>
  );
}
