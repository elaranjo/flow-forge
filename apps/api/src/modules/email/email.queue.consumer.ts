import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Message, MessageBroker, Unsubscribe } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { ResendProvider } from './resend.provider';
import type { EmailSendRequestedEvent } from './email.events';

const TOPIC = 'email.send.requested';

@Injectable()
export class EmailQueueConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailQueueConsumer.name);
  private unsubscribe?: Unsubscribe;

  constructor(
    private readonly prisma: PrismaService,
    private readonly activityService: ActivityService,
    private readonly resendProvider: ResendProvider,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.messageBroker.subscribe<EmailSendRequestedEvent>(TOPIC, (message) =>
      this.handleMessage(message),
    );
    this.logger.log(`Subscribed to ${TOPIC}`);
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  private async handleMessage(message: Message<EmailSendRequestedEvent>): Promise<void> {
    const { emailId, data, tenantId, userId } = message.payload;
    let providerConfirmed = false;

    try {
      const result = await this.resendProvider.send({
        to: data.to,
        subject: data.subject,
        html: data.body,
        cc: data.cc,
        bcc: data.bcc,
      });

      if (!result.success) {
        throw new Error(result.error || 'Failed to send email via Resend');
      }
      providerConfirmed = true;

      await this.prisma.$transaction(async (tx) => {
        await (tx as any).email.update({
          where: { id: emailId },
          data: { status: 'SENT', sentAt: new Date() },
        });
      });

      try {
        await this.activityService.logCreated('EMAIL', emailId, tenantId, userId, {
          to: data.to,
          subject: data.subject,
          status: 'SENT',
          providerId: result.messageId,
        });

        if (data.leadId) {
          await this.activityService.logCreated('EMAIL', emailId, tenantId, userId, { action: 'email_sent_to_lead', leadId: data.leadId, to: data.to });
        }
        if (data.dealId) {
          await this.activityService.logCreated('EMAIL', emailId, tenantId, userId, { action: 'email_sent_to_deal', dealId: data.dealId, to: data.to });
        }
      } catch (auditError) {
        this.logger.error(`Email ${emailId} was sent but its activity log needs reconciliation`, auditError instanceof Error ? auditError.stack : undefined);
      }

      this.logger.log(`Email ${emailId} sent successfully via Resend: ${result.messageId}`);
    } catch (error) {
      this.logger.error('Failed to process email', error instanceof Error ? error.stack : error);
      if (!providerConfirmed) {
        await (this.prisma as any).email.updateMany({ where: { id: emailId }, data: { status: 'FAILED' } });
      } else {
        await (this.prisma as any).email.updateMany({ where: { id: emailId }, data: { status: 'SENT', sentAt: new Date() } }).catch((statusError: unknown) => {
          this.logger.error(`Email ${emailId} delivery was confirmed but status reconciliation failed`, statusError instanceof Error ? statusError.stack : undefined);
        });
      }
    }
  }
}
