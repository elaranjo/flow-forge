import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { SendEmailSchema, EmailSchema } from './email.dto';
import type { SendEmailInput, Email } from './email.dto';
import type { MessageBroker } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import type { EmailSendRequestedEvent } from './email.events';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activityService: ActivityService,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
  ) {}

  async sendEmail(params: SendEmailInput, tenantId?: string | null, userId?: string): Promise<Email> {
    const parsed = SendEmailSchema.parse(params);
    const { to, subject, body, leadId, dealId, cc, bcc } = parsed;

    if (!tenantId) {
      throw new Error('Tenant id is required to send email.');
    }

    try {
      const email = await (this.prisma as any).email.create({
        data: {
          to,
          subject,
          body,
          status: 'QUEUED',
          leadId: leadId || null,
          dealId: dealId || null,
          tenantId,
          sentBy: userId || null,
          sentAt: null,
          cc: cc?.join(',') || null,
          bcc: bcc?.join(',') || null,
        },
      });

      const event: EmailSendRequestedEvent = {
        emailId: email.id,
        data: parsed,
        tenantId,
        userId: userId ?? undefined,
      };

      await this.messageBroker.publish('email.send.requested', event, {
        tenantId,
        correlationId: email.id,
      });

      this.logger.log(`Email queued to ${to} by user ${userId}`);
      return EmailSchema.parse(email);
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}`, error);
      throw error;
    }
  }

  async getEmailsByLead(leadId: string, tenantId?: string | null): Promise<Email[]> {
    const emails = await (this.prisma as any).email.findMany({
      where: {
        leadId,
        ...(tenantId ? { tenantId } : {}),
      },
      orderBy: { sentAt: 'desc' },
    });

    return emails.map((email: any) => EmailSchema.parse(email));
  }

  async getEmailsByDeal(dealId: string, tenantId?: string | null): Promise<Email[]> {
    const emails = await (this.prisma as any).email.findMany({
      where: {
        dealId,
        ...(tenantId ? { tenantId } : {}),
      },
      orderBy: { sentAt: 'desc' },
    });

    return emails.map((email: any) => EmailSchema.parse(email));
  }

  async markAsOpened(emailId: string, tenantId?: string | null): Promise<Email> {
    const email = await (this.prisma as any).email.findFirstOrThrow({
      where: {
        id: emailId,
        ...(tenantId ? { tenantId } : {}),
      },
    });

    const updated = await (this.prisma as any).email.update({
      where: { id: emailId },
      data: {
        status: 'OPENED',
        openedAt: new Date(),
      },
    });

    this.logger.log(`Email ${emailId} marked as opened`);
    return EmailSchema.parse(updated);
  }

  async markAsClicked(emailId: string, tenantId?: string | null): Promise<Email> {
    const email = await (this.prisma as any).email.findFirstOrThrow({
      where: {
        id: emailId,
        ...(tenantId ? { tenantId } : {}),
      },
    });

    const updated = await (this.prisma as any).email.update({
      where: { id: emailId },
      data: {
        status: 'CLICKED',
        clickedAt: new Date(),
      },
    });

    this.logger.log(`Email ${emailId} marked as clicked`);
    return EmailSchema.parse(updated);
  }

  async getEmailStats(tenantId: string): Promise<{
    totalSent: number;
    totalOpened: number;
    totalClicked: number;
    openRate: number;
    clickRate: number;
  }> {
    const [totalSent, totalOpened, totalClicked] = await Promise.all([
      (this.prisma as any).email.count({ where: { tenantId } }),
      (this.prisma as any).email.count({ where: { tenantId, status: { in: ['OPENED', 'CLICKED'] } } }),
      (this.prisma as any).email.count({ where: { tenantId, status: 'CLICKED' } }),
    ]);

    const openRate = totalSent > 0 ? (totalOpened / totalSent) * 100 : 0;
    const clickRate = totalSent > 0 ? (totalClicked / totalSent) * 100 : 0;

    return {
      totalSent,
      totalOpened,
      totalClicked,
      openRate,
      clickRate,
    };
  }
}
