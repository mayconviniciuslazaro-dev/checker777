import { interpretarCnpj, interpretarCpf, type ConsultaCnpj, type ConsultaCpf, type Falha } from "./contatos";

const BASE = "https://dados.snoopintelligence.digital/api/v2";

type Resposta = { estado: "ok"; json: unknown } | { estado: Falha };

// A chave fica só no servidor (Secrets). Nunca registra CPF/CNPJ nos logs.
async function chamar(caminho: string, params: Record<string, string>): Promise<Resposta> {
  const chave = process.env["SNOOP_API_KEY"];
  if (!chave) {
    console.error("SNOOP_API_KEY não configurada");
    return { estado: "sem_acesso" };
  }
  const url = `${BASE}${caminho}?${new URLSearchParams(params).toString()}`;
  try {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const r = await fetch(url, {
        headers: { Authorization: `Bearer ${chave}` },
        signal: AbortSignal.timeout(30000),
      });
      if (r.status === 429) {
        const espera = Math.min(Number(r.headers.get("Retry-After")) || 3, 10);
        await new Promise((ok) => setTimeout(ok, espera * 1000));
        continue;
      }
      if (r.status === 401 || r.status === 403) {
        console.error(`Snoop ${caminho} respondeu ${r.status}`);
        return { estado: "sem_acesso" };
      }
      if (r.status === 400 || r.status === 404) return { estado: "nao_encontrado" };
      if (!r.ok) {
        console.error(`Snoop ${caminho} respondeu ${r.status}`);
        return { estado: "erro" };
      }
      return { estado: "ok", json: await r.json() };
    }
    return { estado: "erro" };
  } catch (e) {
    console.error(`Falha ao consultar a Snoop ${caminho}`, e instanceof Error ? e.name : e);
    return { estado: "erro" };
  }
}

export async function buscarCpf(cpf: string): Promise<ConsultaCpf> {
  const r = await chamar("/cpf", { cpf });
  return r.estado === "ok" ? interpretarCpf(r.json) : { estado: r.estado };
}

export async function buscarCnpj(cnpj: string): Promise<ConsultaCnpj> {
  const r = await chamar("/cnpj", { cnpj });
  return r.estado === "ok" ? interpretarCnpj(r.json) : { estado: r.estado };
}
