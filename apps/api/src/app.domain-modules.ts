import { Module } from '@nestjs/common';
import {
  AUTOMATION_IMPORTS,
  COMMUNICATION_IMPORTS,
  CRM_IMPORTS,
  GOVERNANCE_IMPORTS,
  PLATFORM_IMPORTS,
} from './app.module.imports';

@Module({
  imports: [...PLATFORM_IMPORTS],
  exports: [...PLATFORM_IMPORTS],
})
export class PlatformDomainModule {}

@Module({
  imports: [...CRM_IMPORTS],
  exports: [...CRM_IMPORTS],
})
export class CrmDomainModule {}

@Module({
  imports: [...COMMUNICATION_IMPORTS],
  exports: [...COMMUNICATION_IMPORTS],
})
export class CommunicationDomainModule {}

@Module({
  imports: [...AUTOMATION_IMPORTS],
  exports: [...AUTOMATION_IMPORTS],
})
export class AutomationDomainModule {}

@Module({
  imports: [...GOVERNANCE_IMPORTS],
  exports: [...GOVERNANCE_IMPORTS],
})
export class GovernanceDomainModule {}
