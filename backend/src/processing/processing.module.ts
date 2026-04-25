import { Module } from '@nestjs/common';
import { ProcessingService } from './processing.service';
import { JobModule } from '../job/job.module';
import { ImageModule } from '../image/image.module';

@Module({
  imports: [JobModule, ImageModule],
  providers: [ProcessingService],
  exports: [ProcessingService],
})
export class ProcessingModule {}
