import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CustomerSupportCaseStatus } from '@prisma/client';

export class UpdateSupportCaseDto {
  @IsOptional()
  @IsEnum(CustomerSupportCaseStatus)
  status?: CustomerSupportCaseStatus;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  assigneeUserId?: string | null;
}
