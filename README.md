# OpsPilot

Multi-tenant, offline-first field operations platform with an AI-grounded operational Copilot, supervisor escalation workflow, and direct-to-blob evidence capture.

## Monorepo Architecture

| Workspace | Role |
| --- | --- |
| `apps/api` | Express 5 + TypeScript REST API, `pg-boss` durable ingestion worker, rotating refresh-token auth, RBAC sync engine, Azure Blob SAS allocator |
| `apps/web` | Next.js 16 App Router + Tailwind CSS v4 + `shadcn/ui` Supervisor Command Console with `HttpOnly` cookie BFF auth |
| `apps/mobile` | Expo SDK 57 / React Native local-first worker app with SQLite (WAL), outbox sync, camera compression, and biometric lock |
| `packages/database` | Prisma 7 client + PostgreSQL (`pgvector`) schema & migrations |
| `packages/ai` | PDF/text chunking, batched OpenAI embeddings (`text-embedding-3-small`), tenant-scoped cosine vector retrieval, grounded Copilot |
| `packages/auth` | `HS256` 15m JWT signing/verification, bcrypt hashing, CSPRNG opaque token + SHA-256 helpers |
| `packages/validation` | Shared Zod v4 request/sync schemas |
| `packages/types` | Shared TypeScript contracts |

## Prerequisites

- Node.js `>= 22`
- `pnpm@9.0.0` (`corepack enable`)
- PostgreSQL 16+ with the `pgvector` extension enabled
- Azure Blob Storage connection string (for task evidence & SOP manuals)
- OpenAI API key (for manual vectorization and Copilot answers)

## Local Setup

1. Install dependencies and build workspace packages:
   ```bash
   pnpm install
   pnpm --filter @opspilot/database run generate
   pnpm --filter @opspilot/types build
   pnpm --filter @opspilot/validation build
   pnpm --filter @opspilot/auth build
   pnpm --filter @opspilot/database build
   pnpm --filter @opspilot/ai build
   ```

2. Configure environment files from the `.env.example` templates (never commit `.env` files):
   - `packages/database/.env` (see [packages/database/.env.example](packages/database/.env.example))
   - `apps/api/.env` (see [apps/api/.env.example](apps/api/.env.example))
   - `apps/web/.env.local` (see [apps/web/.env.example](apps/web/.env.example))

3. Apply database migrations:
   ```bash
   pnpm --filter @opspilot/database run migrate:deploy
   ```

4. Run in development:
   ```bash
   pnpm --filter api dev
   pnpm --filter web dev
   pnpm --filter mobile dev
   ```

## Azure Blob CORS Requirement

Direct uploads from `apps/web` (`/documents`) issue `PUT` requests directly to Azure Blob SAS URLs. Configure your Azure Storage Account's Blob CORS rules to allow:
- **Allowed origins:** `http://localhost:3001` (dev) and your production web origin
- **Allowed methods:** `PUT`, `GET`, `OPTIONS`
- **Allowed headers:** `content-type`, `x-ms-blob-type`

## Verification & Tests

```bash
pnpm --filter api test
pnpm --filter api run check-types
pnpm --filter web run check-types && pnpm --filter web run lint && pnpm --filter web run build
pnpm --filter mobile run check-types && pnpm --filter mobile run lint
```

## Production Docker Deployment

```bash
JWT_SECRET="$(openssl rand -hex 32)" docker compose up --build
```
Then apply Prisma migrations against the running Postgres container:
```bash
DATABASE_URL="postgresql://opspilot:opspilot_local_dev@localhost:5432/opspilot?schema=public" \
  pnpm --filter @opspilot/database run migrate:deploy
```
