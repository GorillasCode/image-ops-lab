import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { BatchStatus, ImageStatus, JobStatus } from '@prisma/client';
import { copyFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { JobService } from '../job/job.service';
import { ImageService } from '../image/image.service';

const MAX_RETRIES = 2;
const RETRY_BASE_MS = 400;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function randomProcessingDelayMs() {
  return 1000 + Math.floor(Math.random() * 2000);
}

/**
 * Orchestrates simulated enhancement jobs.
 *
 * **Where a real queue would plug in:** replace `scheduleBackground()` with
 * publishing a message (BullMQ / SQS / Pub/Sub). The HTTP handler would only
 * persist `Job` as `pending` and enqueue `{ jobId }`. A worker process would
 * call `runJob(jobId)` (or a dedicated handler) so API nodes stay stateless.
 *
 * **Where horizontal scaling happens:** workers (separate processes/containers)
 * consume queue shards/partitions. Idempotency keys on `jobId` + image rows
 * prevent duplicate side effects if a message is redelivered.
 *
 * **GPU / remote inference (e.g. Beam.cloud):** the worker would download the
 * object from object storage, call the remote GPU endpoint, then upload results
 * — this service would stay orchestration-only.
 */
@Injectable()
export class ProcessingService {
  private readonly logger = new Logger(ProcessingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobService: JobService,
    private readonly imageService: ImageService,
  ) {}

  /**
   * MVP: schedule work on the same Node event loop after the HTTP response.
   * Production: push to a queue; workers execute `runJob` with backoff + DLQ.
   */
  private scheduleBackground(fn: () => Promise<void>) {
    setImmediate(() => {
      void fn().catch((err: unknown) => {
        this.logger.error(
          `background_job_crashed error=${err instanceof Error ? err.message : String(err)}`,
        );
      });
    });
  }

  async enqueueBatchProcessing(batchId: string) {
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: { images: true },
    });
    if (!batch) {
      throw new NotFoundException(`Batch ${batchId} not found`);
    }
    if (batch.status !== BatchStatus.draft) {
      throw new BadRequestException(
        'Processing is only allowed while the batch is in draft status.',
      );
    }
    if (!batch.images.length) {
      throw new BadRequestException('Add at least one image before processing.');
    }
    const active = await this.jobService.hasActiveJob(batchId);
    if (active) {
      throw new ServiceUnavailableException(
        'A job is already running or queued for this batch.',
      );
    }

    const job = await this.jobService.createPending(batchId);
    this.logger.log(`job_started jobId=${job.id} batchId=${batchId}`);

    this.scheduleBackground(() => this.runJob(job.id));

    return { jobId: job.id, status: JobStatus.pending };
  }

  async runJob(jobId: string) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: { batch: { include: { images: { orderBy: { createdAt: 'asc' } } } } },
    });
    if (!job) {
      this.logger.warn(`runJob_missing_job jobId=${jobId}`);
      return;
    }

    const batchId = job.batchId;
    const images = job.batch.images;

    await this.jobService.markRunning(jobId);
    await this.prisma.batch.update({
      where: { id: batchId },
      data: { status: BatchStatus.processing },
    });

    const root = this.imageService.uploadsRoot();
    await mkdir(join(root, batchId, 'processed'), { recursive: true });

    /**
     * MVP: sequential per image (simple backpressure, easy reasoning).
     * **Parallelism:** chunk images (e.g. 4-wide) with `p-limit` or a worker pool;
     * cap concurrency by CPU/GPU/IO and downstream rate limits.
     */
    let completed = 0;
    const total = images.length;

    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      const progressAfter = ((i + 1) / total) * 100;
      try {
        await this.processImageWithRetries(jobId, batchId, image.id, root);
        completed++;
        this.logger.log(
          `image_processed jobId=${jobId} imageId=${image.id} index=${i + 1}/${total}`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `image_failed jobId=${jobId} imageId=${image.id} error=${msg}`,
        );
        await this.jobService.appendErrorLog(jobId, `image ${image.id}: ${msg}`);
        await this.prisma.image.update({
          where: { id: image.id },
          data: { status: ImageStatus.failed },
        });
      }
      await this.jobService.updateProgress(jobId, progressAfter);
    }

    await this.prisma.batch.update({
      where: { id: batchId },
      data: { status: BatchStatus.completed },
    });
    await this.jobService.markCompleted(jobId);
    this.logger.log(
      `job_completed jobId=${jobId} batchId=${batchId} ok=${completed}/${total}`,
    );
  }

  private async processImageWithRetries(
    jobId: string,
    batchId: string,
    imageId: string,
    root: string,
  ) {
    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        await this.processOneImage(jobId, batchId, imageId, root);
        return;
      } catch (err) {
        lastError = err;
        this.logger.warn(
          `image_retry jobId=${jobId} imageId=${imageId} attempt=${attempt + 1}`,
        );
        await sleep(RETRY_BASE_MS * 2 ** attempt);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  private async processOneImage(
    jobId: string,
    batchId: string,
    imageId: string,
    root: string,
  ) {
    await this.prisma.image.update({
      where: { id: imageId },
      data: { status: ImageStatus.processing },
    });

    await sleep(randomProcessingDelayMs());

    const image = await this.prisma.image.findUnique({ where: { id: imageId } });
    if (!image) {
      throw new Error('Image disappeared during processing');
    }

    const src = join(root, image.originalPath);
    const outName = image.originalPath.split('/').pop() ?? image.id;
    const relativeOut = `${batchId}/processed/${outName}`;
    const dest = join(root, relativeOut);

    await copyFile(src, dest);

    const metadata = {
      enhanced: true,
      simulated: true,
      processedAt: new Date().toISOString(),
      jobId,
    };

    await this.prisma.image.update({
      where: { id: imageId },
      data: {
        status: ImageStatus.done,
        processedPath: relativeOut,
        metadata,
      },
    });
  }
}
