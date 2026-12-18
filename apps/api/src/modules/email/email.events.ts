import type { SendEmailInput } from './email.dto';

export interface EmailSendRequestedEvent {
  emailId: string;
  tenantId: string;
  userId?: string;
  data: SendEmailInput;
}
