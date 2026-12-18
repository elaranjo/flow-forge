// apps/api/src/stripe/stripe.module.ts
import { Module } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { INJECT_STRIPE_SERVICE } from './stripe.provider';
import { StripeController } from './stripe.controller';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [StripeController], // Add StripeController here
  providers: [
    {
      provide: INJECT_STRIPE_SERVICE,
      useClass: StripeService,
    },
  ],
  exports: [INJECT_STRIPE_SERVICE],
})
export class StripeModule {}
