import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { JobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JobService {
  private readonly logger = new Logger(JobService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createPending(batchId: string) {
    const job = await this.prisma.job.create({
      data: { batchId, status: JobStatus.pending, progress: 0 },
    });
    this.logger.log(`job_created jobId=${job.id} batchId=${batchId}`);
    return job;
  }

  async findOne(id: string) {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Job ${id} not found`);
    }
    return job;
  }

  async hasActiveJob(batchId: string) {
    const count = await this.prisma.job.count({
      where: {
        batchId,
        status: { in: [JobStatus.pending, JobStatus.running] },
      },
    });
    return count > 0;
  }

  async markRunning(id: string) {
    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.running,
        startedAt: new Date(),
        progress: 0,
      },
    });
  }

  async updateProgress(id: string, progress: number) {
    return this.prisma.job.update({
      where: { id },
      data: { progress: Math.min(100, Math.max(0, Math.round(progress))) },
    });
  }

  async markCompleted(id: string, errorLog?: string) {
    const job = await this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.completed,
        progress: 100,
        completedAt: new Date(),
        errorLog: errorLog ?? null,
      },
    });
    this.logger.log(`job_completed jobId=${id}`);
    return job;
  }

  async appendErrorLog(id: string, line: string) {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) return;
    const next = job.errorLog ? `${job.errorLog}\n${line}` : line;
    await this.prisma.job.update({
      where: { id },
      data: { errorLog: next.slice(-8000) },
    });
  }
}
