# ImageOps Lab

Minimal, production-structured MVP for learning **batch image processing**, **async jobs**, and **clean NestJS + Next.js** architecture — without building a full SaaS.

## What it demonstrates

- Async-style processing (HTTP returns fast; work continues in the background)
- Job entity with **progress** and status transitions
- Prisma + PostgreSQL for durable metadata
- Local disk storage as an **S3 stand-in**
- REST API shaped like a real pipeline service
- Simple dashboard: list batches, inspect images, before/after previews

## Repository layout

| Path | Role |
|------|------|
| `backend/` | NestJS API (Prisma, modules, processing pipeline) |
| `web/` | Next.js UI (App Router, Tailwind) |
| `docker-compose.yml` | Postgres + API + web (optional `.env` for ports) |
| `docs/learning.md` | Interview-oriented system design notes |
| `docs/image-batch-upload-and-nonblocking-ui.md` | Batched uploads and responsive UI during processing |

## Prerequisites

- Node.js 20+
- Docker (for Postgres)

## Quick start

### Option A — Docker Compose (full stack)

Builds and runs **Postgres**, the **Nest API**, and the **Next.js** app. Uploads persist in the `api_uploads` volume.

```bash
docker compose up --build -d
```

- UI: **http://localhost:3000**
- API: **http://localhost:4000** (health: **http://localhost:4000/health**)
- The API container runs `prisma migrate deploy` on startup.

If **4000** or **3000** is already in use, set host ports (and rebuild the web image if you change the public API URL):

```bash
cp .env.compose.example .env
# edit .env — e.g. API_PORT=4010 and NEXT_PUBLIC_API_URL=http://localhost:4010
docker compose up --build -d
```

Database only (for local `npm run dev` workflows):

```bash
docker compose up -d postgres
```

### Option B — Local Node (Postgres in Docker)

**1. Database**

```bash
docker compose up -d postgres
```

Wait until Postgres is healthy (first run may take a minute).

**2. Backend**

```bash
cd backend
cp .env.example .env   # optional; defaults match docker-compose
npm install
npx prisma migrate dev  # already applied if you use the committed migration
npm run start:dev
```

API listens on **http://localhost:4000** by default (`PORT` in `.env`). Prisma is pinned to **5.x** for a conventional `schema.prisma` + `DATABASE_URL` workflow (Prisma 7+ changes how datasource URLs are configured).

Static files for previews: **http://localhost:4000/files/...** (served from `backend/uploads`).

**3. Frontend**

```bash
cd web
cp .env.local.example .env.local
npm install
npm run dev
```

Open **http://localhost:3000** — you will be redirected to `/batches`.

## Architecture (short)

```mermaid
flowchart LR
  subgraph client [Next.js]
    UI[Batches UI]
  end
  subgraph api [NestJS API]
    B[BatchModule]
    I[ImageModule]
    J[JobModule]
    P[ProcessingModule]
  end
  subgraph data [Data + files]
    PG[(PostgreSQL)]
    FS[Local uploads]
  end
  UI -->|REST| B
  UI -->|REST| I
  UI -->|REST| J
  B --> P
  P --> PG
  P --> FS
  I --> FS
  I --> PG
```

1. **Create batch** → `Batch` row (`draft`).
2. **Upload images** → files on disk + `Image` rows (`pending`).
3. **Process** → `Job` row; background routine copies each file to `processed/`, writes fake metadata, updates progress.
4. **Poll** batch or job for status until `completed`.

See inline comments in `backend/src/processing/processing.service.ts` for where **queues**, **workers**, and **GPU** steps would attach.

## API

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/batches` | Create batch `{ "name": string }` |
| `GET` | `/batches` | List batches (includes image status summaries) |
| `GET` | `/batches/:id` | Batch detail with images and recent jobs |
| `POST` | `/batches/:id/images` | Multipart upload, field name `files` |
| `GET` | `/batches/:id/images` | List images |
| `POST` | `/batches/:id/process` | Start enhancement job `{ jobId, status }` |
| `GET` | `/jobs/:id` | Job status and progress |

## Interview talking points

- **Why a Job row?** So progress survives process restarts and can be shown by any API instance.
- **Why not process in the request?** Timeouts, poor UX, no backpressure — async boundary is the default for multi-second work.
- **How would you scale to 10k users?** Stateless API + object storage + queue + horizontally scaled workers + DB pooling + per-tenant limits.
- **How do you handle failures?** Per-image `failed` state, bounded retries, aggregated `errorLog` on the job, DLQ in a real queue.
- **100 images in under 60 seconds?** Bounded parallelism, faster inference, regional data placement — see `docs/learning.md`.

## Further reading

- [docs/learning.md](./docs/learning.md) — expanded system design notes for interviews.

## License

Private / educational use — adjust as needed.
