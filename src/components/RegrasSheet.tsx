import { SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { REGRAS_PADRAO, type Regras } from "@/lib/processos";

type CampoTexto = "nomes" | "naturezas" | "movimentos";

const CAMPOS: { chave: CampoTexto; titulo: string; ajuda: string }[] = [
  {
    chave: "naturezas",
    titulo: "Naturezas que não interessam",
    ajuda: "O processo sai se a natureza contiver um destes termos.",
  },
  {
    chave: "nomes",
    titulo: "Partes que não interessam",
    ajuda: "O processo sai se o nome de alguma parte contiver um destes termos.",
  },
  {
    chave: "movimentos",
    titulo: "Movimentações de processo encerrado",
    ajuda: "Usadas na consulta de andamento: se a última movimentação for uma destas, o processo é ignorado.",
  },
];

const paraTexto = (r: Regras) => ({
  nomes: r.nomes.join("\n"),
  naturezas: r.naturezas.join("\n"),
  movimentos: r.movimentos.join("\n"),
  maxSocios: String(r.maxSocios),
});

export function RegrasSheet({ regras, onSalvar }: { regras: Regras; onSalvar: (r: Regras) => void }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(() => paraTexto(regras));

  useEffect(() => {
    if (aberto) setTexto(paraTexto(regras));
  }, [aberto, regras]);

  const linhas = (s: string) =>
    s
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal /> Regras de exclusão
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display text-xl">Regras de exclusão</SheetTitle>
          <SheetDescription>
            Um termo por linha. Acentos e maiúsculas não fazem diferença. As regras ficam salvas
            neste navegador.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-4">
          {CAMPOS.map((c) => (
            <label key={c.chave} className="block">
              <span className="text-sm font-semibold">{c.titulo}</span>
              <span className="mb-1.5 block text-xs text-muted-foreground">{c.ajuda}</span>
              <Textarea
                rows={c.chave === "movimentos" ? 3 : 7}
                value={texto[c.chave]}
                onChange={(e) => setTexto((t) => ({ ...t, [c.chave]: e.target.value }))}
              />
            </label>
          ))}
          <label className="block">
            <span className="text-sm font-semibold">Máximo de sócios da empresa</span>
            <span className="mb-1.5 block text-xs text-muted-foreground">
              Empresa no polo ativo com mais sócios que isso vai para "Não interessantes" depois da consulta de contatos.
            </span>
            <Input
              type="number"
              min={1}
              step={1}
              value={texto.maxSocios}
              onChange={(e) => setTexto((t) => ({ ...t, maxSocios: e.target.value }))}
            />
          </label>
        </div>
        <SheetFooter className="flex-row justify-between">
          <Button variant="ghost" onClick={() => setTexto(paraTexto(REGRAS_PADRAO))}>
            Restaurar padrão
          </Button>
          <Button
            onClick={() => {
              onSalvar({
                nomes: linhas(texto.nomes),
                naturezas: linhas(texto.naturezas),
                movimentos: linhas(texto.movimentos),
                maxSocios: Math.max(1, Math.floor(Number(texto.maxSocios)) || REGRAS_PADRAO.maxSocios),
              });
              setAberto(false);
            }}
          >
            Salvar regras
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
