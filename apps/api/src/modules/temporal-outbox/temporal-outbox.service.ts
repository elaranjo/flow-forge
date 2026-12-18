import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { Connection, Client } from '@temporalio/client';
import { PrismaService } from '../../prisma/prisma.service';
import { updateTemporalOutboxSnapshot } from '../../metrics/business-metrics';

type StartPayload = { workflowType: string; taskQueue: string; args: unknown[] };
type SignalPayload = { args?: unknown[] };

@Injectable()
export class TemporalOutboxService implements OnModuleInit {
  private readonly logger = new Logger(TemporalOutboxService.name);
  private dispatching = false;

  constructor(private readonly prisma: PrismaService) {}

  enqueueStartInTransaction(transaction: Prisma.TransactionClient, params: {
    tenantId: string;
    workflowId: string;
    workflowType: string;
    taskQueue: string;
    args: unknown[];
    idempotencyKey: string;
  }) {
    return transaction.temporalCommand.upsert({
      where: { idempotencyKey: params.idempotencyKey },
      create: {
        tenantId: params.tenantId,
        workflowId: params.workflowId,
        commandType: 'START',
        payload: { workflowType: params.workflowType, taskQueue: params.taskQueue, args: params.args } as never,
        idempotencyKey: params.idempotencyKey,
      },
      update: {},
      select: { id: true, status: true },
    });
  }

  enqueueCancelInTransaction(transaction: Prisma.TransactionClient, params: {
    tenantId: string;
    workflowId: string;
    idempotencyKey: string;
  }) {
    return transaction.temporalCommand.upsert({
      where: { idempotencyKey: params.idempotencyKey },
      create: { tenantId: params.tenantId, workflowId: params.workflowId, commandType: 'CANCEL', idempotencyKey: params.idempotencyKey },
      update: {},
      select: { id: true, status: true },
    });
  }

  enqueueSignalInTransaction(transaction: Prisma.TransactionClient, params: {
    tenantId: string;
    workflowId: string;
    signalName: string;
    args?: unknown[];
    idempotencyKey: string;
  }) {
    return transaction.temporalCommand.upsert({
      where: { idempotencyKey: params.idempotencyKey },
      create: {
        tenantId: params.tenantId,
        workflowId: params.workflowId,
        commandType: 'SIGNAL',
        signalName: params.signalName,
        payload: { args: params.args ?? [] } as never,
        idempotencyKey: params.idempotencyKey,
      },
      update: {},
      select: { id: true, status: true },
    });
  }

  async onModuleInit(): Promise<void> {
    void this.dispatchPending();
  }

  async enqueueStart(params: {
    tenantId: string;
    workflowId: string;
    workflowType: string;
    taskQueue: string;
    args: unknown[];
    idempotencyKey: string;
  }) {
    const command = await this.enqueueStartInTransaction(this.prisma, params);
    void this.dispatchPending();
    return command;
  }

  async enqueueSignal(params: {
    tenantId: string;
    workflowId: string;
    signalName: string;
    args?: unknown[];
    idempotencyKey: string;
  }) {
    const command = await this.enqueueSignalInTransaction(this.prisma, params);
    void this.dispatchPending();
    return command;
  }

  async enqueueCancel(params: { tenantId: string; workflowId: string; idempotencyKey: string }) {
    const command = await this.enqueueCancelInTransaction(this.prisma, params);
    void this.dispatchPending();
    return command;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async dispatchPending(): Promise<void> {
    if (this.dispatching) return;
    this.dispatching = true;
    let connection: Connection | undefined;
    try {
      const now = new Date();
      const eligibleWhere: Prisma.TemporalCommandWhereInput = {
        OR: [
          { status: { in: ['QUEUED', 'RETRY'] }, nextAttemptAt: { lte: now } },
          { status: 'PROCESSING', leaseUntil: { lte: now } },
        ],
      };
      const eligible = await this.prisma.temporalCommand.findFirst({
        where: eligibleWhere,
        select: { id: true },
      });
      if (!eligible) return;
      const temporal = await this.createClient();
      const client = temporal.client;
      connection = temporal.connection;
      const skippedCommandIds = new Set<string>();
      for (let processed = 0; processed < 25; processed += 1) {
        const command = await this.prisma.temporalCommand.findFirst({
          where: { ...eligibleWhere, ...(skippedCommandIds.size > 0 ? { id: { notIn: [...skippedCommandIds] } } : {}) },
          orderBy: { sequence: 'asc' },
        });
        if (!command) break;
        const earlierPending = await this.prisma.temporalCommand.findFirst({
          where: {
            workflowId: command.workflowId,
            sequence: { lt: command.sequence },
            status: { in: ['QUEUED', 'PROCESSING', 'RETRY'] },
          },
          select: { id: true },
        });
        if (earlierPending) {
          skippedCommandIds.add(command.id);
          continue;
        }

        const claimWhere = command.status === 'PROCESSING'
          ? { id: command.id, status: 'PROCESSING' as const, leaseUntil: { lte: now } }
          : { id: command.id, status: command.status, nextAttemptAt: { lte: now } };
        const claim = await this.prisma.temporalCommand.updateMany({
          where: claimWhere,
          data: { status: 'PROCESSING', leaseUntil: new Date(now.getTime() + 120_000), attemptCount: { increment: 1 } },
        });
        if (claim.count !== 1) continue;

        try {
          await this.deliver(client, command);
          const executionId = this.executionId(command.payload);
          const workflowType = this.workflowType(command.payload);
          if (command.commandType === 'START' && executionId && workflowType === 'dynamicDslWorkflow') {
            await this.prisma.workflowExecution.updateMany({
              where: { id: executionId, status: 'QUEUED' },
              data: { status: 'RUNNING', startedAt: new Date() },
            });
          }
          if (command.commandType === 'START' && executionId && workflowType === 'salesSequenceWorkflow') {
            await this.prisma.salesSequenceExecution.updateMany({
              where: { id: executionId, status: 'QUEUED' },
              data: { status: 'RUNNING', temporalWorkflowId: command.workflowId },
            });
          }
          await this.prisma.temporalCommand.updateMany({
            where: { id: command.id, status: 'PROCESSING' },
            data: { status: 'COMPLETED', processedAt: new Date(), leaseUntil: null, lastErrorCode: null },
          });
        } catch (error: unknown) {
          const attemptCount = command.attemptCount + 1;
          const terminal = attemptCount >= 10;
          const delayMs = Math.min(30 * 60_000, 30_000 * (2 ** Math.min(attemptCount - 1, 6)));
          await this.prisma.temporalCommand.updateMany({
            where: { id: command.id, status: 'PROCESSING' },
            data: {
              status: terminal ? 'DEAD_LETTER' : 'RETRY',
              nextAttemptAt: new Date(Date.now() + delayMs),
              leaseUntil: null,
              lastErrorCode: this.errorCode(error),
            },
          });
          const executionId = this.executionId(command.payload);
          const workflowType = this.workflowType(command.payload);
          if (terminal && command.commandType === 'START' && executionId && workflowType === 'dynamicDslWorkflow') {
            await this.prisma.workflowExecution.updateMany({
              where: { id: executionId, status: 'QUEUED' },
              data: { status: 'FAILED', error: 'Não foi possível iniciar no Temporal após várias tentativas.', completedAt: new Date() },
            });
          }
          if (terminal && command.commandType === 'START' && executionId && workflowType === 'salesSequenceWorkflow') {
            await this.prisma.salesSequenceExecution.updateMany({
              where: { id: executionId, status: 'QUEUED' },
              data: { status: 'FAILED', stopReason: 'TEMPORAL_START_FAILED', completedAt: new Date() },
            });
          }
          this.logger.warn(`Temporal command ${command.id} ${terminal ? 'moved to dead letter' : 'scheduled for retry'} (${this.errorCode(error)})`);
          // Preserve order: a later signal cannot overtake a command whose outcome is uncertain.
          break;
        }
      }
    } catch (error: unknown) {
      this.logger.debug(`Temporal outbox dispatch deferred (${this.errorCode(error)})`);
    } finally {
      await connection?.close().catch(() => undefined);
      await this.refreshMetrics();
      this.dispatching = false;
    }
  }

  private async refreshMetrics(): Promise<void> {
    try {
      const pendingStatuses = ['QUEUED', 'PROCESSING', 'RETRY'] as const;
      const [groups, oldestPending] = await Promise.all([
        this.prisma.temporalCommand.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.temporalCommand.findFirst({
          where: { status: { in: [...pendingStatuses] } },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        }),
      ]);
      const counts = Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
      updateTemporalOutboxSnapshot({
        counts,
        oldestPendingAgeSeconds: oldestPending ? Math.max(0, (Date.now() - oldestPending.createdAt.getTime()) / 1000) : 0,
      });
    } catch (error: unknown) {
      this.logger.debug(`Temporal outbox metrics refresh deferred (${this.errorCode(error)})`);
    }
  }

  private async createClient(): Promise<{ client: Client; connection: Connection }> {
    const connection = await Connection.connect({
      address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
      apiKey: process.env.TEMPORAL_API_KEY,
      tls: process.env.TEMPORAL_CERT
        ? { clientCertPair: { crt: Buffer.from(process.env.TEMPORAL_CERT, 'base64'), key: Buffer.from(process.env.TEMPORAL_KEY || '', 'base64') } }
        : process.env.TEMPORAL_API_KEY ? true : undefined,
    });
    return { client: new Client({ connection, namespace: process.env.TEMPORAL_NAMESPACE || 'default' }), connection };
  }

  private async deliver(client: Client, command: {
    workflowId: string;
    commandType: 'START' | 'SIGNAL' | 'CANCEL';
    signalName: string | null;
    payload: unknown;
  }): Promise<void> {
    if (command.commandType === 'START') {
      const payload = command.payload as StartPayload;
      try {
        await client.workflow.start(payload.workflowType, {
          workflowId: command.workflowId,
          taskQueue: payload.taskQueue,
          args: payload.args as never[],
        });
      } catch (error: unknown) {
        if (!String(error instanceof Error ? error.message : error).toLowerCase().includes('already started')) throw error;
        // A previous attempt may have succeeded while its response was lost; the stable workflow ID reconciles it.
        await client.workflow.getHandle(command.workflowId).describe();
      }
      return;
    }
    const handle = client.workflow.getHandle(command.workflowId);
    if (command.commandType === 'CANCEL') {
      try {
        await handle.cancel();
      } catch (error: unknown) {
        const description = await handle.describe().catch(() => null);
        const status = description?.status?.name?.toUpperCase();
        if (!status || !['COMPLETED', 'CANCELED', 'TERMINATED', 'FAILED', 'TIMED_OUT'].includes(status)) throw error;
      }
      return;
    }
    const payload = command.payload as SignalPayload | null;
    await handle.signal(command.signalName as never, ...(payload?.args ?? []) as never[]);
  }

  private errorCode(error: unknown): string {
    if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') return error.code.slice(0, 100);
    if (error instanceof Error && error.name) return error.name.slice(0, 100);
    return 'TEMPORAL_COMMAND_FAILED';
  }

  private executionId(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object' || !('args' in payload) || !Array.isArray(payload.args)) return null;
    const firstArgument: unknown = payload.args[0];
    if (!firstArgument || typeof firstArgument !== 'object' || !('executionId' in firstArgument)) return null;
    return typeof firstArgument.executionId === 'string' ? firstArgument.executionId : null;
  }

  private workflowType(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object' || !('workflowType' in payload)) return null;
    return typeof payload.workflowType === 'string' ? payload.workflowType : null;
  }
}
