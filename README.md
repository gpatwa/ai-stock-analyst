# AI Stock Analyst

Self-hosted monorepo for quote-first equity research memos. The app stores company filings and transcripts, indexes page-numbered chunks with pgvector, retrieves source evidence, and asks OpenAI for strict JSON that is validated before being saved.

## Stack

- Monorepo: pnpm workspaces
- Web: Vite, React, TypeScript, Tailwind, shadcn-style UI primitives, TanStack Query, React Router
- API: Fastify, TypeScript, Zod, Prisma
- DB: Postgres with pgvector
- Storage: MinIO in Docker, local disk for dev
- Auth: email/password with bcrypt, short JWT access token, refresh token in httpOnly cookie
- AI: OpenAI SDK used only by the API

## Local Dev

1. Install dependencies:

   ```bash
   npm install -g pnpm@9.15.4
   pnpm install
   ```

2. Create env:

   ```bash
   cp .env.example .env
   ```

   Set `OPENAI_API_KEY` before indexing documents or running analysis.

3. Start Postgres and MinIO:

   ```bash
   docker compose up postgres minio minio-create-bucket
   ```

4. Prepare the database:

   ```bash
   pnpm db:migrate
   pnpm db:seed
   ```

5. Run both apps:

   ```bash
   pnpm dev
   ```

   Web: http://localhost:5173  
   API health: http://localhost:4000/api/health

## Docker

1. Create env and set secrets:

   ```bash
   cp .env.example .env
   ```

   Use a long random `JWT_ACCESS_SECRET` and set `OPENAI_API_KEY`.

2. Build and run:

   ```bash
   docker compose up --build
   ```

   App: http://localhost:8080  
   MinIO console: http://localhost:9001

3. Optional Caddy proxy:

   ```bash
   docker compose --profile proxy up --build
   ```

   Caddy is TLS-ready; replace `:80` in `infra/caddy/Caddyfile` with your domain for automatic certificates.

## Workflow

1. Register or sign in.
2. Create a company or use the seeded NVIDIA company.
3. Upload a PDF or transcript under Documents.
4. Click Index. The API extracts text, chunks it, embeds it, and stores vectors in Postgres.
5. Run a bull, bear, or quarterly memo.
6. Review Outputs. Every saved claim includes a quote, document name, and page. Quotes are checked against the cited indexed source before a memo is saved. Markdown export is available from the memo view.

The seed creates `demo@example.com` with password `demo-password-123` and assigns the seeded NVIDIA company to that account. Change this immediately outside local development.

## API Notes

- All request bodies and route params are validated with Zod.
- Company, document, memo, and indexing routes are scoped to the authenticated account.
- Shared request and response types live in `packages/shared`.
- pgvector similarity search uses raw SQL because Prisma treats vector columns as unsupported scalar fields.
- Quarterly runs use the selected document. If none is selected, the API uses the newest indexed transcript or press release.
- Document indexing is tracked as a background job in the API process. For durable multi-instance workers, replace the in-process boundary with Redis/BullMQ or a database-backed queue.

## Commands

```bash
pnpm dev
pnpm build
pnpm typecheck
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

## Analyst Platform Roadmap

- Completed foundation: account-scoped research, tracked asynchronous indexing, source-quote verification, and structured decision frames with action, horizon, confidence, catalysts, and falsifiers.
- Next: add a provider-backed market-data and estimates adapter with point-in-time snapshots and benchmark/sector context.
- Then: add normalized financial statements, DCF/comps, bull/base/bear sensitivities, portfolio positions, exposure limits, and thesis/catalyst monitoring.
- Before automated recommendations: add walk-forward backtests, paper trading, slippage/fee assumptions, forecast calibration, and drawdown reporting.
