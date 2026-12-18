import { IsEnum, IsString, Matches, MaxLength } from 'class-validator';
import { PrivacyRequestScope } from '@prisma/client';

export class CreatePrivacyErasureRequestDto {
  @IsEnum(PrivacyRequestScope)
  scope!: PrivacyRequestScope;

  @IsString()
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  idempotencyKey!: string;
}
