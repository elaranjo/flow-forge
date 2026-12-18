import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Message, MessageBroker, Unsubscribe } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { JobsService } from '../jobs/jobs.service';
import { LeadsService } from './leads.service';
import { LeadStatus, Job, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { parse } from 'csv-parse/sync';
import axios from 'axios';
import {
  LEAD_IMPORT_DLQ_TOPIC,
  LEAD_IMPORT_REQUESTED_TOPIC,
  type LeadImportDeadLetterEvent,
  type LeadImportRequestedEvent,
} from '../jobs/job.events';
import { NotificationsService } from '../notifications/notifications.service';

const MAX_JOB_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 30_000;
const MAX_RETRY_DELAY_MS = 5 * 60_000;

interface LeadCsvRow {
  name?: string;
  email?: string;
  company?: string;
  status?: string;
  ownerId?: string;
  score?: string;
}

@Injectable()
export class LeadImportConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeadImportConsumer.name);
  private unsubscribe?: Unsubscribe;

  constructor(
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
    private readonly jobsService: JobsService,
    private readonly leadsService: LeadsService,
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.messageBroker.subscribe<LeadImportRequestedEvent>(LEAD_IMPORT_REQUESTED_TOPIC, (message) =>
      this.handleMessage(message),
    );
    this.logger.log(`Subscribed to ${LEAD_IMPORT_REQUESTED_TOPIC}`);
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  private async handleMessage(message: Message<LeadImportRequestedEvent>): Promise<void> {
    await this.withJobRetry(message, async () => {
      const { jobId, tenantId, sourceUrl, replaceExisting, requestedBy } = message.payload;
      if (replaceExisting === true) {
        throw new Error('replaceExisting=true is disabled; use the authenticated CSV preview and per-row confirmation flow.');
      }
      const csvText = await this.downloadCsv(sourceUrl);
      const records = parse(csvText, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as LeadCsvRow[];

      if (records.length === 0) {
        throw new Error('CSV file is empty or missing header row');
      }

      let created = 0;
      for (const row of records) {
        if (!row.name && !row.email) continue;
        const status = this.parseStatus(row.status);
        const score = row.score ? Number(row.score) : undefined;

        await this.leadsService.create(
          {
            name: row.name || 'Lead importado',
            email: row.email,
            company: row.company,
            status,
            ownerId: row.ownerId,
            score,
          } as any,
          tenantId,
          requestedBy,
        );
        created += 1;
      }

      await this.jobsService.markSuccess({
        jobId,
        result: { created, total: records.length },
      });
      this.logger.log(`Lead import finished for tenant ${tenantId}: ${created}/${records.length} created`);
    });
  }

  private async withJobRetry(
    message: Message<LeadImportRequestedEvent>,
    handler: (job: Job) => Promise<void>,
  ): Promise<void> {
    const { payload } = message;
    const job = await this.jobsService.markRunning(payload.jobId);

    try {
      await handler(job);
    } catch (error) {
      const attempt = job.attempt ?? 1;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      this.logger.error(
        `Lead import failed for job ${payload.jobId} (attempt ${attempt}): ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );

      if (attempt < MAX_JOB_ATTEMPTS) {
        const nextAttempt = attempt + 1;
        await this.jobsService.scheduleRetry({
          jobId: payload.jobId,
          attempt: nextAttempt,
          error: errorMessage,
        });

        const delayMs = Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1));
        await this.messageBroker.publish(LEAD_IMPORT_REQUESTED_TOPIC, payload, {
          tenantId: payload.tenantId,
          correlationId: payload.jobId,
          delayMs,
          headers: {
            'x-retry-attempt': String(nextAttempt),
          },
        });

        this.logger.warn(
          `Lead import job ${payload.jobId} scheduled for retry ${nextAttempt}/${MAX_JOB_ATTEMPTS} in ${delayMs}ms`,
        );
        return;
      }

      await this.jobsService.markFailed({
        jobId: payload.jobId,
        error: errorMessage,
      });

      await this.prisma.deadLetterJob.create({
        data: {
          tenantId: payload.tenantId,
          jobId: payload.jobId,
          type: job.type,
          payload: payload as unknown as Prisma.InputJsonValue,
          attempt,
          error: errorMessage,
        },
      });

      const dlqEvent: LeadImportDeadLetterEvent = {
        ...payload,
        failedJobId: payload.jobId,
        attempt,
        error: errorMessage,
        failedAt: new Date().toISOString(),
      };

      await this.messageBroker.publish(LEAD_IMPORT_DLQ_TOPIC, dlqEvent, {
        tenantId: payload.tenantId,
        correlationId: payload.jobId,
      });

      try {
        await this.notificationsService.notifyJobFailed({
          tenantId: payload.tenantId,
          jobId: payload.jobId,
          jobType: job.type,
          attempt,
          maxAttempts: MAX_JOB_ATTEMPTS,
          error: errorMessage,
          actionUrl: '/crm/jobs',
        });
      } catch (notifyError) {
        this.logger.error('Failed to create notification for DLQ job', notifyError as any);
      }

      this.logger.error(`Lead import job ${payload.jobId} moved to DLQ after ${attempt} attempts.`);
    }
  }

  private async downloadCsv(sourceUrl: string): Promise<string> {
    try {
      const response = await axios.get<string>(sourceUrl, {
        responseType: 'text',
        timeout: 15000,
        maxContentLength: 10 * 1024 * 1024, // 10MB
        headers: {
          Accept: 'text/csv,application/octet-stream',
        },
      });
      return response.data;
    } catch (error) {
      throw new Error(
        `Failed to download CSV from ${sourceUrl}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private parseStatus(status?: string): LeadStatus | undefined {
    if (!status) return undefined;
    const normalized = status.toUpperCase();
    if ((Object.keys(LeadStatus) as Array<keyof typeof LeadStatus>).includes(normalized as keyof typeof LeadStatus)) {
      return LeadStatus[normalized as keyof typeof LeadStatus];
    }
    return undefined;
  }
}
