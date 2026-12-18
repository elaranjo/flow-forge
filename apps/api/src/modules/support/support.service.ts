import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHmac, randomBytes } from 'crypto';
import { CustomerSupportCaseCategory, CustomerSupportCaseStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ResendProvider } from '../email/resend.provider';
import { CreateSupportCaseDto } from './dto/create-support-case.dto';
import { UpdateSupportCaseDto } from './dto/update-support-case.dto';
import { resolveSupportRetryPolicy } from './support-retry-policy';
import { recordSupportNotificationTerminalFailure } from '../../metrics/business-metrics';

interface SupportRequester {
  id: string;
  tenantId: string;
  email: string;
  name: string | null;
}

@Injectable()
export class SupportService implements OnModuleInit {
  private readonly logger = new Logger(SupportService.name);
  private dispatching = false;

  constructor(private readonly prisma: PrismaService, private readonly resendProvider: ResendProvider) {}

  private hashRateLimitKey(value: string): string {
    const secret = process.env.SUPPORT_RATE_LIMIT_SECRET || process.env.JWT_SECRET || 'local-development-support-rate-limit-key';
    return createHmac('sha256', secret).update(value.trim().toLowerCase()).digest('hex');
  }

  private async checkPublicRateLimit(email: string, ipAddress: string): Promise<void> {
    const now = new Date();
    const windowStart = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000);
    const limits = [
      { keyHash: this.hashRateLimitKey(`support:email:${email}`), max: 3 },
      { keyHash: this.hashRateLimitKey(`support:ip:${ipAddress}`), max: 8 },
    ];
    const counts = await Promise.all(limits.map(({ keyHash }) => this.prisma.authActionRateLimit.upsert({
      where: { keyHash_windowStart: { keyHash, windowStart } },
      create: { keyHash, windowStart, attempts: 1 },
      update: { attempts: { increment: 1 } },
      select: { attempts: true },
    })));
    if (counts.some((count, index) => count.attempts > limits[index].max)) {
      throw new HttpException('Limite de solicitações atingido. Tente novamente mais tarde.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async createPublic(input: CreateSupportCaseDto, ipAddress: string) {
    if (input.website) {
      return { accepted: true, message: 'Se a solicitação foi válida, ela foi registrada.' };
    }
    await this.checkPublicRateLimit(input.email, ipAddress);
    return this.createCase(input, null);
  }

  async createAuthenticated(input: CreateSupportCaseDto, requester: SupportRequester) {
    return this.createCase(input, requester);
  }

  private async createCase(input: CreateSupportCaseDto, requester: SupportRequester | null) {
    const protocol = `FF-${new Date().toISOString().slice(0, 7).replace('-', '')}-${randomBytes(5).toString('hex').toUpperCase()}`;
    const requesterEmail = requester?.email ?? input.email.trim().toLowerCase();
    const requesterName = requester?.name?.trim() || input.name.trim();
    const { caseRecord, notificationId } = await this.prisma.$transaction(async (transaction) => {
      const createdCase = await transaction.customerSupportCase.create({
        data: {
          protocol,
          tenantId: requester?.tenantId ?? null,
          requesterUserId: requester?.id ?? null,
          requesterName,
          requesterEmail,
          subject: input.subject.trim(),
          category: input.category as CustomerSupportCaseCategory,
          status: 'OPEN',
          notificationStatus: 'PENDING',
        },
        select: { id: true, protocol: true, status: true, createdAt: true },
      });
      const message = await transaction.customerSupportMessage.create({
        data: { caseId: createdCase.id, authorUserId: requester?.id ?? null, authorName: requesterName, body: input.message.trim(), internalOnly: false },
        select: { id: true },
      });
      const notification = await transaction.supportNotification.create({
        data: {
          caseId: createdCase.id,
          messageId: message.id,
          recipientEmail: process.env.SUPPORT_INBOX_EMAIL?.trim() ?? '',
          kind: 'CASE_CREATED',
          idempotencyKey: `${protocol}:created`,
        },
        select: { id: true },
      });
      return { caseRecord: createdCase, notificationId: notification.id };
    });
    if (notificationId) await this.tryDispatchNotification(notificationId);
    this.logger.log(`Support case created: ${caseRecord.protocol}`);
    return {
      accepted: true,
      protocol: caseRecord.protocol,
      status: caseRecord.status,
      createdAt: caseRecord.createdAt,
      message: 'Solicitação registrada. Guarde o protocolo para acompanhar o atendimento.',
    };
  }

  async listMine(requester: SupportRequester) {
    return this.prisma.customerSupportCase.findMany({
      where: {
        tenantId: requester.tenantId,
        requesterUserId: requester.id,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        protocol: true,
        subject: true,
        category: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        messages: {
          where: { internalOnly: false },
          orderBy: { createdAt: 'asc' },
          select: { authorName: true, body: true, createdAt: true },
        },
      },
    });
  }

  async reopenMine(protocol: string, requester: SupportRequester, body: string) {
    const caseRecord = await this.prisma.customerSupportCase.findFirst({
      where: { protocol, tenantId: requester.tenantId, requesterUserId: requester.id },
      select: { id: true, status: true },
    });
    if (!caseRecord) throw new NotFoundException('Solicitação de suporte não encontrada.');
    if (caseRecord.status !== 'RESOLVED' && caseRecord.status !== 'CLOSED') {
      throw new HttpException('Esta solicitação ainda está em atendimento.', HttpStatus.CONFLICT);
    }

    const message = await this.prisma.$transaction(async (transaction) => {
      const reopened = await transaction.customerSupportCase.updateMany({
        where: { id: caseRecord.id, status: caseRecord.status },
        data: { status: 'OPEN', resolvedAt: null },
      });
      if (reopened.count !== 1) {
        throw new HttpException('A solicitação mudou durante a atualização. Atualize o histórico e tente novamente.', HttpStatus.CONFLICT);
      }
      const createdMessage = await transaction.customerSupportMessage.create({
        data: {
          caseId: caseRecord.id,
          authorUserId: requester.id,
          authorName: requester.name || requester.email,
          body: body.trim(),
          internalOnly: false,
        },
        select: { id: true },
      });
      return transaction.supportNotification.create({
        data: {
          caseId: caseRecord.id,
          messageId: createdMessage.id,
          recipientEmail: process.env.SUPPORT_INBOX_EMAIL?.trim() ?? '',
          kind: 'CASE_REOPENED',
          idempotencyKey: `${protocol}:reopened:${randomBytes(8).toString('hex')}`,
        },
        select: { id: true },
      });
    });
    await this.tryDispatchNotification(message.id);
    return { protocol, status: 'OPEN' as const };
  }

  async addOperatorReply(protocol: string, actor: SupportRequester, body: string) {
    const caseRecord = await this.prisma.customerSupportCase.findUnique({
      where: { protocol },
      select: { id: true, status: true, requesterEmail: true },
    });
    if (!caseRecord) throw new NotFoundException('Solicitação de suporte não encontrada.');
    if (caseRecord.status === 'CLOSED') {
      throw new HttpException('Reabra a solicitação antes de enviar uma resposta ao cliente.', HttpStatus.CONFLICT);
    }

    const caseId = caseRecord.id;
    const requesterEmail = caseRecord.requesterEmail;
    const message = await this.prisma.$transaction(async (transaction) => {
      const createdMessage = await transaction.customerSupportMessage.create({
        data: {
          caseId,
          authorUserId: actor.id,
          authorName: actor.name || actor.email,
          body: body.trim(),
          internalOnly: false,
        },
        select: { id: true },
      });
      await transaction.customerSupportCase.update({
        where: { id: caseId },
        data: { status: 'WAITING_CUSTOMER', resolvedAt: null },
      });
      return transaction.supportNotification.create({
        data: {
          caseId,
          messageId: createdMessage.id,
          recipientEmail: requesterEmail,
          kind: 'OPERATOR_REPLY',
          idempotencyKey: `${protocol}:reply:${randomBytes(8).toString('hex')}`,
        },
        select: { id: true },
      });
    });
    await this.tryDispatchNotification(message.id);
    return { protocol, status: 'WAITING_CUSTOMER' as const, notificationStatus: 'PENDING' as const };
  }

  async listQueue(status?: CustomerSupportCaseStatus) {
    return this.prisma.customerSupportCase.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      select: {
        protocol: true,
        tenantId: true,
        requesterName: true,
        requesterEmail: true,
        subject: true,
        category: true,
        status: true,
        assigneeUserId: true,
        createdAt: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          select: { authorName: true, body: true, internalOnly: true, createdAt: true },
        },
        notifications: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { kind: true, status: true, attempts: true, nextAttemptAt: true, lastErrorCode: true, createdAt: true, sentAt: true },
        },
      },
    });
  }

  async listAssignableOperators() {
    return this.prisma.user.findMany({
      where: { role: 'ROOT' },
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
      select: { id: true, name: true, email: true },
    });
  }

  async updateQueueCase(protocol: string, actor: SupportRequester, input: UpdateSupportCaseDto) {
    const current = await this.prisma.customerSupportCase.findUnique({
      where: { protocol },
      select: { id: true, status: true, assigneeUserId: true },
    });
    if (!current) throw new NotFoundException('Solicitação de suporte não encontrada.');

    if (input.assigneeUserId) {
      const assignee = await this.prisma.user.findFirst({
        where: { id: input.assigneeUserId, role: 'ROOT' },
        select: { id: true },
      });
      if (!assignee) throw new ForbiddenException('Atribua a solicitação a um operador autorizado.');
    }

    const status = input.status ?? current.status;
    const assigneeUserId = input.assigneeUserId === undefined ? current.assigneeUserId : input.assigneeUserId;
    const auditDetails = [
      input.status && input.status !== current.status ? `status=${current.status}->${input.status}` : null,
      input.assigneeUserId !== undefined && input.assigneeUserId !== current.assigneeUserId
        ? `assignee=${input.assigneeUserId ? 'assigned' : 'unassigned'}`
        : null,
    ].filter((value): value is string => value !== null);
    if (auditDetails.length === 0) return { protocol, status, assigneeUserId };

    const resolvedAt = status === 'RESOLVED' || status === 'CLOSED' ? new Date() : null;
    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.customerSupportCase.updateMany({
        where: { id: current.id, status: current.status, assigneeUserId: current.assigneeUserId },
        data: { status, assigneeUserId, resolvedAt },
      });
      if (updated.count !== 1) throw new ForbiddenException('A solicitação mudou durante a atualização. Atualize a fila e tente novamente.');
      await transaction.customerSupportMessage.create({
        data: {
          caseId: current.id,
          authorUserId: actor.id,
          authorName: actor.name || actor.email,
          body: `Atualização interna: ${auditDetails.join('; ')}`,
          internalOnly: true,
        },
      });
    });
    return { protocol, status, assigneeUserId };
  }

  async retryNotifications(protocol: string, actor: SupportRequester): Promise<{ protocol: string; queued: number }> {
    const caseRecord = await this.prisma.customerSupportCase.findUnique({ where: { protocol }, select: { id: true } });
    if (!caseRecord) throw new NotFoundException('Solicitação de suporte não encontrada.');
    const candidates = await this.prisma.supportNotification.findMany({
      where: { caseId: caseRecord.id, status: { in: ['FAILED', 'BLOCKED'] } },
      select: { id: true, kind: true },
    });
    const queued = await this.prisma.$transaction(async (transaction) => {
      let count = 0;
      for (const notification of candidates) {
        const updated = await transaction.supportNotification.updateMany({
          where: { id: notification.id, caseId: caseRecord.id, status: { in: ['FAILED', 'BLOCKED'] } },
          data: {
            status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), leaseUntil: null, lastErrorCode: null,
            ...(notification.kind === 'OPERATOR_REPLY' ? {} : { recipientEmail: process.env.SUPPORT_INBOX_EMAIL?.trim() ?? '' }),
          },
        });
        count += updated.count;
      }
      if (count > 0) {
        await transaction.customerSupportMessage.create({
          data: {
            caseId: caseRecord.id,
            authorUserId: actor.id,
            authorName: actor.name || actor.email,
            body: `Atualização interna: ${count} notificação(ões) reenfileirada(s) manualmente.`,
            internalOnly: true,
          },
        });
      }
      return count;
    });
    void this.dispatchPending();
    return { protocol, queued };
  }

  async onModuleInit(): Promise<void> {
    void this.dispatchPending();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async dispatchPending(): Promise<void> {
    if (this.dispatching) return;
    this.dispatching = true;
    try {
      const now = new Date();
      const pending = await this.prisma.supportNotification.findMany({
        where: {
          OR: [
            { status: { in: ['PENDING', 'RETRY'] }, nextAttemptAt: { lte: now } },
            { status: 'SENDING', leaseUntil: { lte: now } },
          ],
        },
        orderBy: { createdAt: 'asc' },
        take: 25,
        select: { id: true },
      });
      for (const notification of pending) await this.dispatchNotification(notification.id);
    } catch (error: unknown) {
      this.logger.error('Support notification dispatch scan failed', error instanceof Error ? error.stack : undefined);
    } finally {
      this.dispatching = false;
    }
  }

  private async dispatchNotification(notificationId: string): Promise<void> {
    const now = new Date();
    const claim = await this.prisma.supportNotification.updateMany({
      where: {
        id: notificationId,
        OR: [
          { status: { in: ['PENDING', 'RETRY'] }, nextAttemptAt: { lte: now } },
          { status: 'SENDING', leaseUntil: { lte: now } },
        ],
      },
      data: { status: 'SENDING', attempts: { increment: 1 }, nextAttemptAt: now, leaseUntil: new Date(now.getTime() + 120_000) },
    });
    if (claim.count !== 1) return;

    const notification = await this.prisma.supportNotification.findUnique({
      where: { id: notificationId },
      include: {
        supportCase: { select: { protocol: true, requesterName: true, requesterEmail: true, subject: true, category: true } },
        message: { select: { authorName: true, body: true } },
      },
    });
    if (!notification) return;

    const recipientEmail = notification.kind === 'OPERATOR_REPLY'
      ? notification.supportCase.requesterEmail
      : notification.recipientEmail;
    if (!recipientEmail) {
      recordSupportNotificationTerminalFailure('recipient_unconfigured');
      await this.prisma.supportNotification.update({
        where: { id: notification.id },
        data: { status: 'BLOCKED', leaseUntil: null, lastErrorCode: 'SUPPORT_RECIPIENT_NOT_CONFIGURED' },
      });
      this.logger.error(`Support notification ${notification.id} blocked: SUPPORT_INBOX_EMAIL is not configured.`);
      return;
    }
    if (!process.env.RESEND_API_KEY) {
      recordSupportNotificationTerminalFailure('email_provider_unconfigured');
      await this.prisma.supportNotification.update({
        where: { id: notification.id },
        data: { status: 'BLOCKED', leaseUntil: null, lastErrorCode: 'EMAIL_PROVIDER_NOT_CONFIGURED' },
      });
      this.logger.error(`Support notification ${notification.id} blocked: email provider is not configured.`);
      return;
    }

    const { supportCase, message } = notification;
    const isReply = notification.kind === 'OPERATOR_REPLY';
    const subject = isReply
      ? `Atualização do suporte Flow Forge · ${supportCase.protocol}`
      : `Nova solicitação de suporte · ${supportCase.protocol}`;
    const greeting = isReply ? `Olá, ${supportCase.requesterName}.` : 'Nova solicitação recebida.';
    const html = `<p>${this.escapeHtml(greeting)}</p><p><strong>Protocolo:</strong> ${this.escapeHtml(supportCase.protocol)}</p><p><strong>Assunto:</strong> ${this.escapeHtml(supportCase.subject)}</p><p>${this.escapeHtml(message.body).replace(/\n/g, '<br>')}</p>`;
    const text = `${greeting}\nProtocolo: ${supportCase.protocol}\nAssunto: ${supportCase.subject}\n\n${message.body}`;
    const delivery = await this.resendProvider.send({
      to: recipientEmail,
      subject,
      html,
      text,
      idempotencyKey: notification.idempotencyKey,
    });
    if (delivery.success) {
      await this.prisma.supportNotification.update({
        where: { id: notification.id },
        data: { status: 'SENT', sentAt: new Date(), providerMessageId: delivery.messageId ?? null, leaseUntil: null, lastErrorCode: null },
      });
      return;
    }

    const attempt = notification.attempts;
    const policy = resolveSupportRetryPolicy();
    if (policy.kind === 'unavailable') {
      recordSupportNotificationTerminalFailure('retry_policy_unavailable');
      await this.prisma.supportNotification.update({
        where: { id: notification.id },
        data: {
          status: 'BLOCKED',
          leaseUntil: null,
          lastErrorCode: policy.errorCode,
          retryPolicyVersion: null,
        },
      });
      this.logger.error(`Support notification ${notification.id} blocked: ${policy.errorCode}.`);
      return;
    }

    const delayMinutes = policy.delaysMinutes[attempt - 1];
    const terminal = delayMinutes === undefined;
    const nextAttemptAt = terminal ? new Date() : new Date(Date.now() + delayMinutes * 60_000);
    if (Number.isNaN(nextAttemptAt.getTime())) {
      recordSupportNotificationTerminalFailure('retry_policy_invalid');
      await this.prisma.supportNotification.update({
        where: { id: notification.id },
        data: { status: 'BLOCKED', leaseUntil: null, lastErrorCode: 'SUPPORT_RETRY_POLICY_INVALID', retryPolicyVersion: null },
      });
      this.logger.error(`Support notification ${notification.id} blocked: SUPPORT_RETRY_POLICY_INVALID.`);
      return;
    }
    await this.prisma.supportNotification.update({
      where: { id: notification.id },
      data: {
        status: terminal ? 'FAILED' : 'RETRY',
        nextAttemptAt,
        leaseUntil: null,
        lastErrorCode: 'EMAIL_DELIVERY_FAILED',
        retryPolicyVersion: policy.version,
      },
    });
    if (terminal) recordSupportNotificationTerminalFailure('retries_exhausted');
    this.logger.error(`Support notification ${notification.id} ${terminal ? 'exhausted retries and requires operator escalation' : `scheduled retry ${attempt} under policy ${policy.version}`}.`);
  }

  private async tryDispatchNotification(notificationId: string): Promise<void> {
    try {
      await this.dispatchNotification(notificationId);
    } catch (error: unknown) {
      this.logger.error(`Support notification ${notificationId} remains queued after a dispatch error.`, error instanceof Error ? error.stack : undefined);
    }
  }

  private escapeHtml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }
}
