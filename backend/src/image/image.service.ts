import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BatchStatus, ImageStatus } from '@prisma/client';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';

const MAX_IMAGES_PER_BATCH = 20;

@Injectable()
export class ImageService {
  private readonly logger = new Logger(ImageService.name);

  constructor(private readonly prisma: PrismaService) {}

  uploadsRoot() {
    return join(process.cwd(), 'uploads');
  }

  resolveDiskPath(relativePath: string) {
    return join(this.uploadsRoot(), relativePath);
  }

  /** Public URL path segment after static mount (e.g. /files/...) */
  fileUrlPath(relativePath: string) {
    return `/files/${relativePath.split('/').join('/')}`;
  }

  async ensureBatchDirs(batchId: string) {
    const root = this.uploadsRoot();
    await mkdir(join(root, batchId, 'original'), { recursive: true });
    await mkdir(join(root, batchId, 'processed'), { recursive: true });
  }

  async addUploadedFiles(batchId: string, files: Express.Multer.File[]) {
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: { _count: { select: { images: true } } },
    });
    if (!batch) {
      throw new NotFoundException(`Batch ${batchId} not found`);
    }
    if (batch.status !== BatchStatus.draft) {
      throw new BadRequestException(
        'Uploads are only allowed while the batch is in draft status.',
      );
    }
    const existing = batch._count.images;
    if (existing + files.length > MAX_IMAGES_PER_BATCH) {
      throw new BadRequestException(
        `A batch may have at most ${MAX_IMAGES_PER_BATCH} images.`,
      );
    }

    await this.ensureBatchDirs(batchId);

    const created = [];
    for (const file of files) {
      const relative = `${batchId}/original/${file.filename}`;
      const image = await this.prisma.image.create({
        data: {
          batchId,
          filename: file.originalname,
          size: file.size,
          originalPath: relative,
          status: ImageStatus.pending,
        },
      });
      created.push(image);
      this.logger.log(
        `image_uploaded imageId=${image.id} batchId=${batchId} filename=${image.filename} size=${image.size}`,
      );
    }
    return created;
  }

  listForBatch(batchId: string) {
    return this.prisma.image.findMany({
      where: { batchId },
      orderBy: { createdAt: 'asc' },
    });
  }
}
