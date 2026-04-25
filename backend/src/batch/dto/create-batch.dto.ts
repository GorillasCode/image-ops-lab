import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateBatchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;
}
