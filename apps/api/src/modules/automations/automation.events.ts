import type { AutomationTrigger } from './automations.dto';

export const AUTOMATION_TRIGGER_TOPIC = 'automation.triggered';

export interface AutomationTriggerEvent {
  trigger: AutomationTrigger;
  dealId: string;
  tenantId: string;
}
