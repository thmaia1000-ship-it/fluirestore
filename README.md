# FluireStore | Moldes para Foto-Ímã & Orçamentos

Aplicação web para montar folhas A4 de produção da FluireStore com 12 moldes de foto-ímã (`60,1 × 60,1 mm`) em grade `3 × 4` centralizada, edição individual de enquadramento, guia de `5 × 5 cm`, painel administrativo de acessos e menu de **Orçamentos** com numeração única compartilhada (`YYYY-NNN`) entre múltiplos dispositivos, impressão A4 personalizada e exportação PDF.

## Rodar localmente (com numeração compartilhada na rede)

Terminal 1 — servidor de armazenamento e numeração de orçamentos (`:3001`):

```bash
npm run dev:api
# ou com Bun: bun server/index.mjs
```

Terminal 2 — interface web Vite (`:5173`, com proxy automático `/api` -> `:3001`):

```bash
npm install
npm run dev
# ou com Bun: bun --bun run dev
```

Todos os dispositivos na mesma rede Wi-Fi/LAN acessando o endereço `Network:` do Vite compartilham o mesmo contador atômico de orçamentos (`./data/fluirestore-quotes.json`), garantindo que os números (`2026-001`, `2026-002`, ...) nunca se repitam.

## Testes e build de produção

```bash
bun test
npm run build
# ou: bun --bun run build
```

## Publicar no Render

O repositório inclui o arquivo [`render.yaml`](./render.yaml) configurado como **Web Service Node** servindo tanto a interface (`dist/`) quanto a API de armazenamento compartilhado (`/api/quotes`):

1. No painel do [Render](https://dashboard.render.com/), clique em **New +** -> **Blueprint** (ou **Web Service**).
2. Conecte o repositório `thmaia1000-ship-it/fluirestore` (branch `main`).
3. O Render executará `npm install && npm run build` e iniciará com `npm start` (`node server/index.mjs`).

### Persistência permanente gratuita (opcional, recomendado no Render Free)

No plano gratuito do Render, o disco local pode ser reiniciado em deploys/hibernações. Para manter os orçamentos e o contador `YYYY-NNN` salvos definitivamente na nuvem (zero custo inicial), basta criar um banco **Redis gratuito** no [Upstash](https://upstash.com/) e adicionar no painel **Environment** do Render:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

O servidor detecta automaticamente essas variáveis e passa a usar `INCR` atômico no Redis REST (`UpstashQuoteStore`). Sem elas, usa automaticamente o arquivo local atômico `./data/fluirestore-quotes.json` (`FileQuoteStore`).
