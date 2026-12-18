import { IsString, MaxLength, MinLength } from 'class-validator';

export class RejectPrivacyErasureRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
