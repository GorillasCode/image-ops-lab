import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { mkdirSync } from 'fs';
import { ImageService } from './image.service';

function multerFilename(_req: unknown, file: Express.Multer.File, cb: (e: Error | null, name: string) => void) {
  const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  cb(null, `${randomUUID()}-${safe}`);
}

function multerDestination(req: { params?: { batchId?: string } }, _file: Express.Multer.File, cb: (e: Error | null, dest: string) => void) {
  const batchId = req.params?.batchId;
  if (!batchId) {
    cb(new Error('batchId is required'), '');
    return;
  }
  const dir = join(process.cwd(), 'uploads', batchId, 'original');
  mkdirSync(dir, { recursive: true });
  cb(null, dir);
}

@Controller('batches/:batchId/images')
export class ImageController {
  constructor(private readonly imageService: ImageService) {}

  @Post()
  @UseInterceptors(
    FilesInterceptor('files', 20, {
      storage: diskStorage({
        destination: multerDestination,
        filename: multerFilename,
      }),
      fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
          cb(new Error('Only image uploads are allowed'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  async upload(
    @Param('batchId') batchId: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    if (!files?.length) {
      throw new BadRequestException('No files uploaded');
    }
    return this.imageService.addUploadedFiles(batchId, files);
  }

  @Get()
  list(@Param('batchId') batchId: string) {
    return this.imageService.listForBatch(batchId);
  }
}
