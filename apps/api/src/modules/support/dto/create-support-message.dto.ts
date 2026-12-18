import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateSupportMessageDto {
  @IsString()
  @MinLength(10)
  @MaxLength(8000)
  body!: string;
}
