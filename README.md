# Checker 777

Triagem de processos a partir dos arquivos TXT: separa nos 4 cenários (Empresa/Pessoa), tira duplicados e exporta cada grupo, com consulta de andamento (DataJud) e de contatos e renda do polo ativo (Snoop).

## Stack

TanStack Start, React, Tailwind, hospedagem na Vercel e banco no Neon (Postgres).

## Rodar localmente

```sh
npm i
cp .env.example .env.local   # preencha DATABASE_URL e SNOOP_API_KEY
npm run db:migrate           # cria as tabelas no Neon
npm run usuario -- voce@exemplo.com "uma senha com 10+ caracteres"
npm run dev
```

## Contas de acesso

Não há cadastro nem recuperação por e-mail. Para criar uma conta ou trocar a senha, rode `npm run usuario -- email senha`.

## Publicar na Vercel

1. Importe o repositório. O build é `npm run build`; o Nitro gera o formato da Vercel sozinho.
2. Em Settings → Environment Variables, cadastre `DATABASE_URL` e `SNOOP_API_KEY`.
3. Rode `npm run db:migrate` uma vez com a `DATABASE_URL` do Neon.

## Testes

`npm test`
