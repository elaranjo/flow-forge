export const LEAD_IMPORT_REQUESTED_TOPIC = 'leads.import.requested';
export const LEAD_IMPORT_DLQ_TOPIC = 'leads.import.dlq';

export interface LeadImportRequestedEvent {
  jobId: string;
  tenantId: string;
  sourceUrl: string;
  replaceExisting?: boolean;
  requestedBy?: string;
}

export interface LeadImportDeadLetterEvent extends LeadImportRequestedEvent {
  failedJobId: string;
  attempt: number;
  error: string;
  failedAt: string;
}
