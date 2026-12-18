import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class ClassifyPrivacyErasureSourceDto {
  @IsIn(['DELETE', 'ANONYMIZE', 'PROVIDER_REQUEST', 'NOT_APPLICABLE'])
  action!: 'DELETE' | 'ANONYMIZE' | 'PROVIDER_REQUEST' | 'NOT_APPLICABLE';

  @IsString()
  @MinLength(3)
  @MaxLength(80)
  reasonCode!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  evidenceReference!: string;
}
