<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Case files are parsed and triaged only in the browser (`src/lib/processos.ts`); never send file contents or party data to a server, except the CPF/CNPJ of the polo ativo for the contacts lookup below. Why: files hold CPF, phones and income.
- The app server functions are `src/lib/datajud.functions.ts` (receives a 20-digit case number, queries CNJ DataJud) and `src/lib/snoop.functions.ts` (receives one CPF or CNPJ of the polo ativo, queries Snoop for income, phones and CNPJ partners), both behind `requireSupabaseAuth`. The Snoop key is the `SNOOP_API_KEY` secret and stays server-side. Why: neither API is callable from the browser safely, and only what the lookup needs leaves it.
- Triage rules (grouping, exclusion, duplicates by number or by requerente keeping the oldest, closed cases, income ordering) live in pure functions in `src/lib/processos.ts` and `src/lib/contatos.ts` with tests in `src/test/`. Why: they are the user's business rules.
- Sign-in is Lovable Cloud email/password with public sign-up disabled; there is no sign-up screen and accounts are created in the Cloud Users view. Why: only people the owner registers may use the tool.
- The tool lives under `src/routes/_authenticated/` (client-only gate); `/auth` and `/reset-password` are the only public routes. Why: nothing of the tool renders without a session.
- List filters are the pure `filtrar` in `src/lib/processos.ts`; they affect the list and exports, never the group counts. Why: counts must show the full triage.
- Theme is the `dark` class on `<html>`, set before paint by `SCRIPT_TEMA` and stored in localStorage; header colors use the `header` tokens. Why: avoids a flash and keeps the navy header out of dark mode.
