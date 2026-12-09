import { Scale } from "lucide-react";
import type { ReactNode } from "react";

import { TemaToggle } from "@/components/TemaToggle";

/** Moldura das telas de entrada e de nova senha. */
export function TelaAcesso({ subtitulo, children }: { subtitulo: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="flex justify-end p-4">
        <TemaToggle />
      </div>
      <main className="flex flex-1 items-center justify-center px-4 pb-24">
        <div className="w-full max-w-sm">
          <div className="text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-md bg-gold text-header">
              <Scale className="size-6" />
            </span>
            <h1 className="mt-4 font-display text-3xl font-semibold">Checker 777</h1>
            <p className="mt-1 text-sm text-muted-foreground">{subtitulo}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
