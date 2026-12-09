# FluireStore | Moldes para Foto-Ímã

Aplicação web para montar folhas A4 de produção da FluireStore com 12 moldes de foto-ímã (`60,3 × 60,1 mm`) em grade `3 × 4` centralizada, com edição individual de enquadramento, guia de `5 × 5 cm` no editor, contorno de recorte opcional, impressão A4 em tamanho real e exportação para PDF A4 100% no navegador.

## Rodar localmente

Com **Node.js (>= 20.19)**:

```bash
npm install
npm run dev
```

Com **Bun**:

```bash
bun install
bun --bun run dev
```

O servidor fica disponível em `http://localhost:5173/` e na rede local (`host: true`).

## Testes e build de produção

```bash
bun test
npm run build
# ou: bun --bun run build
```

## Publicar no Render

O repositório inclui o arquivo [`render.yaml`](./render.yaml) configurado para **Static Site**:

### Opção 1: Blueprint (`render.yaml`)
1. No painel do [Render](https://dashboard.render.com/), clique em **New +** -> **Blueprint**.
2. Conecte o repositório `thmaia1000-ship-it/fluirestore`.
3. O Render reconhecerá automaticamente o serviço estático `fluirestore-moldes-foto-ima` e fará o deploy.

### Opção 2: Static Site manual
1. No painel do Render, clique em **New +** -> **Static Site**.
2. Conecte o repositório `thmaia1000-ship-it/fluirestore` (branch `main`).
3. Configure:
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
4. Em **Redirects/Rewrites**, adicione `/*` -> `/index.html` (`Rewrite`).
