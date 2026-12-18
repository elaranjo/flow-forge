import { IsString, MaxLength, MinLength } from 'class-validator';

export class ReleasePrivacyRetentionHoldDto {
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  reasonCode!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  evidenceReference!: string;
}
