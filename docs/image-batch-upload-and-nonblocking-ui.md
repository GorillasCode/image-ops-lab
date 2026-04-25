# Image batch uploads and non-blocking UI

Practical best practices for uploading many images efficiently and keeping the interface responsive during uploads and long-running processing. Use this as a checklist when extending the MVP or comparing approaches in interviews.

---

## 1. Objectives and constraints

**Why batch at all?**

- Fewer HTTP round-trips and less per-request overhead than uploading one file at a time in separate requests.
- Easier to align a logical “batch” in the product with a bounded set of files per operation.

**When a single huge multipart request is not enough**

- **Payload limits**: reverse proxies, gateways, and frameworks often cap body size; very large batches can hit memory pressure on the server while buffering.
- **Retry granularity**: if one request fails halfway through, you may need to retry only failed slices rather than the entire batch.
- **Fairness and backpressure**: many concurrent giant uploads can starve other tenants or exhaust disk/DB connections.

**Direct multipart to your API** works well for moderate sizes and trusted clients. At scale, **pre-signed uploads to object storage** (S3/GCS) let the API stay thin: create metadata rows, return URLs, let the client PUT bytes in parallel or multipart, then notify the API when done.

---

## 2. Client-side batching strategies

### Single multipart request

Append many files to one `FormData` and `POST` once. This minimizes latency overhead and matches a simple “add up to N images to this batch” flow.

**Tradeoffs**

- **Pros**: simple client, one server handler, atomic-ish “this batch of files arrived together.”
- **Cons**: all-or-nothing retry story unless the server supports partial success; total body size must fit limits end-to-end.

### Chunked requests (K files per request)

Split a large selection into slices (for example 10 files per request). Useful when total size or count exceeds a single request limit.

**Tradeoffs**

- **Pros**: smaller bodies, finer retries, can show progress “chunk 2 of 5.”
- **Cons**: more requests, need clear rules for partial failure (some chunks succeeded), optional server support for “append to batch” semantics.

### Per-file parallel uploads

Many simultaneous `POST` or PUT operations.

**Tradeoffs**

- **Pros**: maximum parallelism for bandwidth.
- **Cons**: browsers limit concurrent connections per host (typically ~6); can overload the API or storage unless capped; harder to reason about ordering and completion.

### Ordering and limits

- Keep **client max file count** in sync with **server limits** (Multer `maxCount`, DTO validation, etc.) so users see validation before the network round-trip when possible.
- Return and display **actionable errors** (413, 400 with message) instead of generic “upload failed.”

### Optional preprocessing (resize, compress, strip EXIF)

- Reduces bytes and speeds up transfer.
- Heavy synchronous decode/encode on the **main thread** can jank the UI; prefer **Web Workers**, **OffscreenCanvas**, or WASM-based codecs, or do minimal work and let the server normalize.

---

## 3. Keeping the UI non-blocking during upload

### Avoid blocking the main thread

Upload handlers should not run large synchronous work: reading huge files into memory as base64 strings, synchronous image decode on many megapixels, etc. Prefer streaming APIs and offload CPU-heavy transforms.

### Progress and feedback

- **Batch-level** progress: “Uploading 12 images…” plus overall bar if you know total bytes.
- **Per-file** progress requires tracking each request or using a multipart reader on the server for server-push of progress (less common for simple REST).

**Note:** The browser `fetch` API does not expose upload progress the way `XMLHttpRequest` does. For fine-grained upload bars, libraries often use XHR or split uploads into measurable chunks.

### Interaction patterns

- **Global busy state** on the drop zone (disabled input, `pointer-events-none`, “Uploading…”) is simple and prevents double-submits; it also **blocks further drops** until the request completes.
- **Alternatives** for richer UX: upload **queue** with cancel, allow navigation while uploads continue (global store + toasts), or **background** uploads with idempotent server keys so retries are safe.

---

## 4. Keeping the UI responsive during processing

### Thin HTTP handlers and durable jobs

For work that can exceed a few seconds or fail mid-flight:

1. Validate input, persist a **job** (or equivalent) in the database, return quickly with identifiers.
2. Let **workers** (queue consumers, separate processes) perform the heavy pipeline.
3. Drive UI from **persisted status and progress**, not from an open HTTP connection holding the work.

This pattern is described for this repo in [learning.md](./learning.md) (async jobs section).

### Polling versus push

- **Polling** (`setInterval` / `setTimeout` loop calling `GET` until terminal state) is easy to implement and works through corporate proxies; use **backoff** when the job is idle or complete to avoid pointless traffic.
- **SSE or WebSocket** reduces redundant requests and can push progress events; adds connection lifecycle and infra complexity.

### React and high-frequency updates

- Prefer **stable callbacks** (`useCallback`) and **narrow state updates** so polling does not recreate large subtrees unnecessarily.
- For large lists, consider **virtualization** so re-renders stay cheap.
- React 18 **`useTransition`** / marking updates as non-urgent can keep typing and navigation smooth while stale job data refreshes in the background.

### Server-side parallelism

Sequential per-image processing is easy to reason about; production systems usually add **bounded concurrency** (worker pool, `p-limit`, semaphores) tuned to CPU, GPU memory, disk I/O, and downstream rate limits. Document the chosen cap and how you observe saturation (queue depth, latency).

---

## 5. Reliability checklist

- **Retries**: exponential backoff on 5xx and transient network errors; avoid thundering herds.
- **Idempotency**: where clients retry the same logical upload, use stable keys or server-side deduplication so you do not create duplicate rows.
- **Partial failure**: if one file in a batch fails validation or storage, surface which file failed and whether others succeeded.
- **Abandoned uploads**: lifecycle rules for orphaned blobs (temp prefixes, TTL) when metadata creation and blob upload are separate steps.

---

## 6. In this codebase

| Concern | Where to look |
|--------|----------------|
| Multipart upload endpoint (up to 20 files, image MIME filter) | [`backend/src/image/image.controller.ts`](../backend/src/image/image.controller.ts) |
| Persisting uploaded files and `Image` rows for a batch | [`backend/src/image/image.service.ts`](../backend/src/image/image.service.ts) |
| Client: one `FormData` with multiple `files` parts, then refresh batch | [`web/src/app/batches/[id]/page.tsx`](../web/src/app/batches/[id]/page.tsx) |
| Client: max 20 files, busy/disabled drop zone during upload | [`web/src/components/image-ops/UploadArea.tsx`](../web/src/components/image-ops/UploadArea.tsx) |
| Async job execution and sequential per-image processing | [`backend/src/processing/processing.service.ts`](../backend/src/processing/processing.service.ts) |
| Polling batch detail while status is `processing` | [`web/src/app/batches/[id]/page.tsx`](../web/src/app/batches/[id]/page.tsx) |
| Interview-oriented async job pattern | [`docs/learning.md`](./learning.md) |

---

This MVP favors clarity: local disk, in-process scheduling, and simple polling. The practices above describe how the same boundaries (REST + job state + background work) scale toward queues, object storage, and richer client UX.
