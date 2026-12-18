import { Injectable } from '@nestjs/common';
import { buildAppRouter } from './app-router.registry';
import {
  TrpcAutomationDeps,
  TrpcBusinessDeps,
  TrpcCommunicationDeps,
  TrpcPlatformDeps,
} from './trpc-domain-deps';

@Injectable()
export class TrpcService {
  constructor(
    private readonly platformDeps: TrpcPlatformDeps,
    private readonly businessDeps: TrpcBusinessDeps,
    private readonly communicationDeps: TrpcCommunicationDeps,
    private readonly automationDeps: TrpcAutomationDeps,
  ) {}

  getAppRouter() {
    return buildAppRouter({
      platform: this.platformDeps.toRouterDeps(),
      business: this.businessDeps.toRouterDeps(),
      communication: this.communicationDeps.toRouterDeps(),
      automation: this.automationDeps.toRouterDeps(),
    });
  }
}

export type AppRouter = ReturnType<TrpcService['getAppRouter']>;
