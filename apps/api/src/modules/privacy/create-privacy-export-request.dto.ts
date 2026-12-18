import { IsEnum } from 'class-validator';
import { PrivacyRequestScope } from '@prisma/client';

export class CreatePrivacyExportRequestDto {
  @IsEnum(PrivacyRequestScope)
  scope!: PrivacyRequestScope;
}
