import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BatchStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BatchService {
  private readonly logger = new Logger(BatchService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(name: string) {
    const batch = await this.prisma.batch.create({
      data: { name, status: BatchStatus.draft },
    });
    this.logger.log(`batch_created batchId=${batch.id} name=${batch.name}`);
    return batch;
  }

  findAll() {
    return this.prisma.batch.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { images: true } },
        images: { select: { status: true } },
        jobs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
  }

  async findOne(id: string) {
    const batch = await this.prisma.batch.findUnique({
      where: { id },
      include: {
        images: { orderBy: { createdAt: 'asc' } },
        jobs: { orderBy: { createdAt: 'desc' }, take: 3 },
      },
    });
    if (!batch) {
      throw new NotFoundException(`Batch ${id} not found`);
    }
    return batch;
  }

  async setStatus(id: string, status: BatchStatus) {
    return this.prisma.batch.update({
      where: { id },
      data: { status },
    });
  }

  async assertExists(id: string) {
    const exists = await this.prisma.batch.count({ where: { id } });
    if (!exists) {
      throw new NotFoundException(`Batch ${id} not found`);
    }
  }
}
