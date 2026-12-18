import { Module } from '@nestjs/common';
import { TrpcService } from './trpc.service';
import { TrpcController } from './trpc.controller';
import { StripeRouter } from '../modules/stripe/stripe.router';
import { CircuitBreakerService } from '../common/circuit-breaker/circuit-breaker.service';
import {
  TrpcAutomationDeps,
  TrpcBusinessDeps,
  TrpcCommunicationDeps,
  TrpcPlatformDeps,
} from './trpc-domain-deps';
import {
  AutomationDomainModule,
  CommunicationDomainModule,
  CrmDomainModule,
  GovernanceDomainModule,
  PlatformDomainModule,
} from '../app.domain-modules';

@Module({
  imports: [
    PlatformDomainModule,
    CrmDomainModule,
    CommunicationDomainModule,
    AutomationDomainModule,
    GovernanceDomainModule,
  ],
  controllers: [TrpcController],
  providers: [
    TrpcService,
    TrpcBusinessDeps,
    TrpcCommunicationDeps,
    TrpcAutomationDeps,
    TrpcPlatformDeps,
    StripeRouter,
    CircuitBreakerService,
  ],
  exports: [TrpcService],
})
export class TrpcModule {}
