import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { SSOService } from './sso.service';
import { SSOController } from './sso.controller';
import { SSOJwtService } from './sso-jwt.service';
import { SSOTenantService } from './sso-tenant.service';
import { SSOMetadataService } from './sso-metadata.service';
import { SamlStrategy } from './strategies/saml.strategy';
import { OAuth2Strategy } from './strategies/oauth2.strategy';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    PassportModule.register({ session: true }),
  ],
  controllers: [SSOController],
  providers: [
    SSOService,
    SSOJwtService,
    SSOTenantService,
    SSOMetadataService,
    SamlStrategy,
    OAuth2Strategy,
  ],
  exports: [SSOService, SSOJwtService, SSOTenantService, SSOMetadataService],
})
export class SSOModule {}
