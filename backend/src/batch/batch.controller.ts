import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { BatchService } from './batch.service';
import { CreateBatchDto } from './dto/create-batch.dto';
import { ProcessingService } from '../processing/processing.service';

@Controller('batches')
export class BatchController {
  constructor(
    private readonly batchService: BatchService,
    private readonly processingService: ProcessingService,
  ) {}

  @Post()
  create(@Body() dto: CreateBatchDto) {
    return this.batchService.create(dto.name);
  }

  @Get()
  findAll() {
    return this.batchService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.batchService.findOne(id);
  }

  @Post(':id/process')
  process(@Param('id') id: string) {
    return this.processingService.enqueueBatchProcessing(id);
  }
}
