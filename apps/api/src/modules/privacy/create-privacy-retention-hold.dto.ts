import { IsDateString, IsString, MaxLength, MinLength } from 'class-validator';

export class CreatePrivacyRetentionHoldDto {
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  reasonCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  owner!: string;

  @IsDateString()
  dueAt!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  evidenceReference!: string;
}
