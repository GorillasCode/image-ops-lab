# ImageOps Lab — learning notes (interview mode)

This document explains how the MVP maps to production systems and how to talk about it in interviews.

## 1. How batch processing works

A **batch** is a logical unit of work: many images that share lifecycle and metadata (owner, campaign, etc.). The API creates a `Batch` row, then clients attach `Image` rows by uploading files. When the user starts processing, the server creates a `Job` that references the batch and drives per-image state transitions.

In this repo, processing is **orchestration + storage**: copy bytes from `uploads/.../original` to `.../processed` and attach fake metadata. In production, the same orchestration pattern applies; only the **worker step** changes (decode, inference, encode, upload results).

## 2. How async jobs work

**Sync** request/response is wrong for long work: it ties up HTTP threads, hits gateway timeouts, and gives poor UX.

**Async** pattern used here:

1. `POST /batches/:id/process` validates input, persists a `Job` as `pending`, returns `{ jobId }` immediately.
2. Work continues **after** the response using `setImmediate` (MVP stand-in for a queue consumer).
3. Clients poll `GET /batches/:id` or `GET /jobs/:id` for `progress` and terminal states.

The important interview point: the HTTP handler is **thin** (validate + enqueue + respond); durable progress lives in the database.

## 3. How to scale this system

- **API tier**: stateless horizontally scaled containers behind a load balancer.
- **Storage**: object storage (S3/GCS) instead of local disk; pre-signed URLs for uploads/downloads.
- **Database**: Postgres for metadata; read replicas or caching for hot read paths; connection pooling (PgBouncer).
- **Workers**: separate processes that pull work and call GPU/CPU inference; scale worker count independently from API.
- **Backpressure**: limit concurrency per worker and per tenant; shed load when queues grow (429 / retry-after).

## 4. How to process 100 images in under 60 seconds

Rough capacity planning:

- If one image takes ~1s end-to-end, **100 sequential workers** finish in ~1s (idealized). Real systems have overhead.
- **Parallelize** with a bounded pool (e.g. 16–64 concurrent tasks) tuned to GPU VRAM, CPU, and network.
- **Batch inference** where the model supports it (multiple crops in one forward pass).
- **Pipelines**: overlap download, inference, and upload using streaming and async I/O.
- **Regional placement**: run workers close to storage to cut latency.

Sub-60s for 100 images is a **product requirement** that translates into concurrency, model latency, and infra budget — not magic.

## 5. Tradeoffs: sync vs async

| Sync | Async |
|------|--------|
| Simple mental model | Better UX and reliability for long tasks |
| Risk of timeouts | Requires job model, polling/webhooks, idempotency |
| Hard to retry safely | Natural fit for queues, DLQs, and retries |

Rule of thumb: if work can exceed **~few seconds** or is **failure-prone**, default to async.

## 6. Where to add queues

In `ProcessingService.enqueueBatchProcessing`, replace `scheduleBackground()` with:

- enqueue message `{ jobId, batchId }` to **BullMQ** (Redis), **SQS**, or **Pub/Sub**
- optionally store a `dedupeKey` / `idempotencyKey` on the job row

The API should not assume which worker instance will execute the job.

## 7. Where to add workers

A **worker** is any process that:

1. Consumes queue messages
2. Loads image metadata from DB + object storage
3. Runs enhancement / ML / external API
4. Writes outputs + updates `Image` and `Job` rows (transactionally where possible)

Workers should be **deployed separately** from the Nest HTTP app so they can scale on GPU-heavy nodes.

## 8. How to move to AWS (high level)

- **Uploads**: S3 buckets with lifecycle policies; clients upload via pre-signed URLs; API only stores keys.
- **API**: ECS/Fargate or Lambda (with limits) behind ALB + AWS WAF.
- **Jobs**: SQS + ECS workers (or Step Functions for complex DAGs).
- **DB**: RDS Postgres with automated backups and Multi-AZ if needed.
- **Observability**: CloudWatch logs/metrics, tracing (X-Ray/OpenTelemetry), alarms on queue depth and error rate.
- **Secrets**: SSM Parameter Store / Secrets Manager — never commit credentials.

---

This MVP intentionally keeps **clarity over complexity**: one repo, local disk, in-process scheduling — but the **boundaries** (REST + Job row + background execution) mirror what you would ship in production.
