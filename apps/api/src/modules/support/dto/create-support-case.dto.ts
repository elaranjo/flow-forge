import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CustomerSupportCaseCategory } from '@prisma/client';

export class CreateSupportCaseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  subject!: string;

  @IsEnum(CustomerSupportCaseCategory)
  category!: CustomerSupportCaseCategory;

  @IsString()
  @MinLength(10)
  @MaxLength(8000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(0)
  website?: string;
}
