import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { BatchModule } from './batch/batch.module';
import { ImageModule } from './image/image.module';
import { JobModule } from './job/job.module';

@Module({
  imports: [PrismaModule, BatchModule, ImageModule, JobModule],
})
export class AppModule {}
