import type { Lead } from './leads.dto';

/**
 * Event emitted when a new lead is created
 * This event can trigger workflows, notifications, and other automated actions
 */
export class LeadCreatedEvent {
  constructor(
    public readonly leadId: string,
    public readonly tenantId: string,
    public readonly lead: Lead,
    public readonly userId?: string,
    public readonly timestamp: Date = new Date(),
  ) {}
}

/**
 * Event emitted when a lead is updated
 */
export class LeadUpdatedEvent {
  constructor(
    public readonly leadId: string,
    public readonly tenantId: string,
    public readonly lead: Lead,
    public readonly changes: Record<string, any>,
    public readonly userId?: string,
    public readonly timestamp: Date = new Date(),
  ) {}
}

/**
 * Event emitted when a lead is deleted
 */
export class LeadDeletedEvent {
  constructor(
    public readonly leadId: string,
    public readonly tenantId: string,
    public readonly userId?: string,
    public readonly timestamp: Date = new Date(),
  ) {}
}

/**
 * Event emitted when a lead status changes
 */
export class LeadStatusChangedEvent {
  constructor(
    public readonly leadId: string,
    public readonly tenantId: string,
    public readonly fromStatus: string,
    public readonly toStatus: string,
    public readonly userId?: string,
    public readonly timestamp: Date = new Date(),
  ) {}
}

/**
 * Event emitted when a lead is converted to a deal
 */
export class LeadConvertedEvent {
  constructor(
    public readonly leadId: string,
    public readonly dealId: string,
    public readonly dealTitle: string,
    public readonly dealValue: string,
    public readonly tenantId: string,
    public readonly userId?: string,
    public readonly timestamp: Date = new Date(),
  ) {}
}

/**
 * Event names as constants for type safety
 */
export const LEAD_EVENTS = {
  CREATED: 'lead.created',
  UPDATED: 'lead.updated',
  DELETED: 'lead.deleted',
  STATUS_CHANGED: 'lead.status.changed',
  CONVERTED: 'lead.converted',
} as const;
