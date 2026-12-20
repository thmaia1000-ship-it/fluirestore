# FluireStore | Moldes para Foto-Ímã, Orçamentos & Administração

Aplicação web completa para produção da FluireStore com moldes A4 de foto-ímã (`60,1 × 60,1 mm`), menu **Produção**, **Orçamentos** personalizados com numeração sequencial única (`YYYY-NNN`), **Painel Administrativo** de acessos, recuperação de senha e **banco de dados relacional** (PostgreSQL na nuvem + SQLite automático no local).

## Banco de dados

O servidor (`server/db.mjs`) cria automaticamente todas as tabelas na inicialização e escolhe o banco automaticamente:

- **PostgreSQL** (`DATABASE_URL` definido): ideal para produção no **Render** usando um banco gratuito do [Neon](https://neon.tech/) ou [Supabase](https://supabase.com/).
- **SQLite** (padrão local quando `DATABASE_URL` não está definido): salva em `./data/fluirestore.db` (zero configuração).

Tabelas criadas automaticamente:
- `users`: acessos do Painel Administrativo (senhas protegidas com hash `scrypt` + salt; usuário padrão inicial `fluire` / `240424`).
- `quote_counters`: contador atômico por ano (`YYYY-NNN`, sem repetição entre dispositivos e sem reuso após exclusão).
- `quotes`: orçamentos completos sincronizados entre dispositivos.
- `password_reset_requests`: solicitações de “Esqueci a senha” (`br3tech.am@gmail.com`).
- `app_settings`: logo personalizado da FluireStore e chave de sessão.

## Rodar localmente

Terminal 1 — servidor API + banco SQLite (`:3001`):

```bash
npm run dev:api
# ou com Bun: bun server/index.mjs
```

Terminal 2 — interface Vite (`:5173`, proxy `/api` -> `:3001`):

```bash
npm install
npm run dev
# ou com Bun: bun --bun run dev
```

Todos os dispositivos na mesma rede Wi-Fi/LAN compartilham o mesmo banco de dados (`./data/fluirestore.db`).

## Testes e build de produção

```bash
bun test
npm run build
# ou: bun --bun run build
```

## Publicar no Render com PostgreSQL gratuito

1. Crie um banco **PostgreSQL gratuito** no [Neon](https://neon.tech/) ou [Supabase](https://supabase.com/) (ou Render PostgreSQL) e copie a string de conexão (`DATABASE_URL`).
2. No [Render](https://dashboard.render.com/), clique em **New +** -> **Blueprint** (ou **Web Service**) e conecte `thmaia1000-ship-it/fluirestore` (branch `main`).
3. Em **Environment** do serviço no Render, adicione:
   - `DATABASE_URL` = sua string de conexão PostgreSQL.
4. O Render fará o build (`npm install && npm run build`) e iniciará com `npm start` (`node server/index.mjs`), criando todas as tabelas e o administrador padrão `fluire` / `240424` automaticamente.
