import { Check, Copy, RotateCcw, Archive, Phone } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatarReais, telefonesDoSocio, type ContatoProcesso } from "@/lib/contatos";
import type { Andamento, MarcaManual, Polo, Triado } from "@/lib/processos";

function PoloView({ titulo, polo }: { titulo: string; polo: Polo }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {titulo}
      </p>
      {polo.partes.length === 0 && <p className="text-sm text-muted-foreground">Não informado</p>}
      {polo.partes.map((parte, i) => (
        <div key={i} className="mt-1">
          <p className="text-sm font-medium leading-snug break-words">{parte.nome}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {parte.tipoDoc ? `${parte.tipoDoc} ${parte.doc ?? ""}` : "sem documento"}
          </p>
        </div>
      ))}
      {polo.advogados.length > 0 && (
        <p className="mt-1.5 text-xs text-muted-foreground break-words">
          Adv.: {polo.advogados.map((a) => `${a.nome}${a.oab ? ` (OAB ${a.oab})` : ""}`).join("; ")}
        </p>
      )}
    </div>
  );
}

function textoAndamento(a: Andamento | undefined): string | null {
  if (!a) return null;
  if (a.estado === "ok") {
    const d = new Date(a.data);
    const data = Number.isNaN(d.getTime()) ? "" : ` em ${d.toLocaleDateString("pt-BR")}`;
    return `Última movimentação: ${a.movimento}${data}`;
  }
  if (a.estado === "nao_encontrado") return "Andamento: não encontrado na base do CNJ";
  if (a.estado === "sem_suporte") return "Andamento: tribunal não disponível na consulta";
  return "Andamento: a base do CNJ não respondeu";
}

function ContatoView({ contato }: { contato: ContatoProcesso }) {
  const [copiado, setCopiado] = useState(false);
  if (contato.status === "pendente") {
    if (contato.renda === null) return null;
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Renda presumida (do arquivo): {formatarReais(contato.renda)}. Sem telefones no arquivo; use
        "Buscar contatos" para consultar.
      </p>
    );
  }
  if (contato.status === "sem_documento") {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Contatos: o polo ativo não tem CPF/CNPJ no arquivo.
      </p>
    );
  }
  if (contato.status === "sem_retorno") {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Contatos: a consulta não trouxe dados do polo ativo.
      </p>
    );
  }
  return (
    <div className="mt-4 rounded-md border bg-muted/40 p-3 text-xs" data-testid="contato">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Contatos do polo ativo{contato.doArquivo ? " (do arquivo)" : ""}
          </p>
          <p>
            Renda presumida:{" "}
            <span className="font-medium">
              {contato.renda !== null ? formatarReais(contato.renda) : "não encontrada"}
            </span>
          </p>
          {contato.empresas.map((e) => (
            <p key={e.cnpj} className="break-words text-muted-foreground">
              {e.razaoSocial || e.cnpj}
              {e.capitalSocial !== null ? ` · capital social ${formatarReais(e.capitalSocial)}` : ""}
              {` · ${e.qtdSocios} sócio${e.qtdSocios === 1 ? "" : "s"}`}
            </p>
          ))}
          {contato.sociosIgnorados && (
            <p className="text-muted-foreground">
              Sócios não consultados: o quadro passa do limite de sócios.
            </p>
          )}
        </div>
        {contato.telefones.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const texto =
                contato.empresas.length > 0
                  ? contato.socios.map((s) => `Nome -- ${s.nome}\nTelefones -- ${telefonesDoSocio(s)}`).join("\n\n")
                  : contato.telefones.join("\n");
              void navigator.clipboard.writeText(texto).then(() => {
                setCopiado(true);
                setTimeout(() => setCopiado(false), 1500);
              });
            }}
          >
            {copiado ? <Check /> : <Copy />}
            {copiado ? "Copiado" : "Copiar telefones"}
          </Button>
        )}
      </div>
      {contato.empresas.length > 0 ? (
        contato.socios.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="font-semibold">Sócios:</p>
            {contato.socios.map((s, i) => (
              <div key={`${s.nome}-${i}`} className="break-words">
                <p>
                  <span className="text-muted-foreground">Nome -- </span>
                  <span className="font-medium">{s.nome}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">Telefones -- </span>
                  <span className="font-mono">{telefonesDoSocio(s)}</span>
                </p>
              </div>
            ))}
          </div>
        )
      ) : contato.telefones.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono">
          {contato.telefones.map((t) => (
            <li key={t} className="flex items-center gap-1">
              <Phone className="size-3 text-muted-foreground" /> {t}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-muted-foreground">Nenhum telefone encontrado.</p>
      )}
    </div>
  );
}

export function ProcessoCard({
  item,
  andamento,
  contato,
  marca,
  onMarcar,
}: {
  item: Triado;
  andamento: Andamento | undefined;
  contato: ContatoProcesso | undefined;
  marca: MarcaManual | undefined;
  onMarcar: (marca: MarcaManual | null) => void;
}) {
  const { processo: p, grupo, motivo } = item;
  const [copiado, setCopiado] = useState(false);
  const descartado = grupo === "NAO_INTERESSANTE" || grupo === "ENCERRADO" || grupo === "DUPLICADO";
  const and = textoAndamento(andamento);

  return (
    <article
      data-testid="processo-card"
      className="rounded-lg border bg-card p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-mono text-sm font-medium tracking-tight">{p.numero || "Sem número"}</h3>
          <p className="mt-0.5 text-sm text-foreground/80">
            {[p.classe, p.natureza].filter(Boolean).join(" · ") || "Sem natureza informada"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(p.numero).then(() => {
                setCopiado(true);
                setTimeout(() => setCopiado(false), 1500);
              });
            }}
          >
            {copiado ? <Check /> : <Copy />}
            {copiado ? "Copiado" : "Copiar nº"}
          </Button>
          {marca ? (
            <Button variant="outline" size="sm" onClick={() => onMarcar(null)}>
              <RotateCcw /> Desfazer marcação
            </Button>
          ) : grupo === "DUPLICADO" ? null : descartado ? (
            <Button variant="outline" size="sm" onClick={() => onMarcar("manter")}>
              <RotateCcw /> Manter mesmo assim
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => onMarcar("encerrado")}>
              <Archive /> Marcar encerrado
            </Button>
          )}
        </div>
      </div>

      {motivo && (
        <p className="mt-3 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground">
          {motivo}
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <PoloView titulo="Polo ativo" polo={p.ativo} />
        <PoloView titulo="Polo passivo" polo={p.passivo} />
      </div>

      {contato && <ContatoView contato={contato} />}

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t pt-3 text-xs sm:grid-cols-4">
        {[
          ["Valor da causa", p.valorCausa],
          ["Início", p.dataInicio],
          ["Órgão julgador", p.orgao],
          ["Arquivo", p.arquivo],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="min-w-0">
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd className="font-medium break-words">{valor || "-"}</dd>
          </div>
        ))}
      </dl>

      {(and || p.cenarioInferido) && (
        <p className="mt-3 text-xs text-muted-foreground">
          {and}
          {and && p.cenarioInferido ? " · " : ""}
          {p.cenarioInferido ? "Tipo de uma das partes deduzido pelo nome (sem CPF/CNPJ)." : ""}
        </p>
      )}
    </article>
  );
}
