import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogRetentionService } from './audit-log-retention.service';

export type AuditLogSeverity = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

export interface AuditLogEntry {
  tenantId: string;
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  severity?: AuditLogSeverity;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  gdprRelevant?: boolean;
  soc2Relevant?: boolean;
}

export interface AuditLogFilter {
  tenantId: string;
  userId?: string;
  action?: string;
  entityType?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(
    private prisma: PrismaService,
    private retentionService: AuditLogRetentionService,
  ) {}

  async log(entry: AuditLogEntry): Promise<void> {
    try {
      const severity = entry.severity || 'INFO';
      const gdprRelevant = entry.gdprRelevant || false;
      const soc2Relevant = entry.soc2Relevant || false;

      const expiresAt = await this.retentionService.calculateExpirationDate(
        entry.tenantId,
        gdprRelevant,
        soc2Relevant,
      );

      await this.prisma.$executeRaw`
        INSERT INTO "AuditLog" (
          id, "tenantId", "userId", action, "entityType", "entityId", 
          severity, metadata, "ipAddress", "userAgent", "gdprRelevant", 
          "soc2Relevant", "expiresAt", timestamp
        ) VALUES (
          gen_random_uuid()::text,
          ${entry.tenantId},
          ${entry.userId || null},
          ${entry.action},
          ${entry.entityType},
          ${entry.entityId || null},
          ${severity}::"AuditLogSeverity",
          ${entry.metadata ? JSON.stringify(entry.metadata) : null}::jsonb,
          ${entry.ipAddress || null},
          ${entry.userAgent || null},
          ${gdprRelevant},
          ${soc2Relevant},
          ${expiresAt},
          NOW()
        )
      `;
      
      this.logger.log(
        `Audit: ${entry.action} on ${entry.entityType}${entry.entityId ? ` (${entry.entityId})` : ''} by user ${entry.userId || 'system'}`
      );
    } catch (error) {
      this.logger.error(`Failed to log audit entry: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async query(filter: AuditLogFilter) {
    const where: any = {
      tenantId: filter.tenantId,
    };

    if (filter.userId) where.userId = filter.userId;
    if (filter.action) where.action = filter.action;
    if (filter.entityType) where.entityType = filter.entityType;
    
    if (filter.startDate || filter.endDate) {
      where.timestamp = {};
      if (filter.startDate) where.timestamp.gte = filter.startDate;
      if (filter.endDate) where.timestamp.lte = filter.endDate;
    }

    const [logs, total] = await Promise.all([
      this.prisma.$queryRaw`
        SELECT * FROM "AuditLog"
        WHERE "tenantId" = ${filter.tenantId}
        ${filter.userId ? this.prisma.$queryRaw`AND "userId" = ${filter.userId}` : this.prisma.$queryRaw``}
        ${filter.action ? this.prisma.$queryRaw`AND action = ${filter.action}` : this.prisma.$queryRaw``}
        ${filter.entityType ? this.prisma.$queryRaw`AND "entityType" = ${filter.entityType}` : this.prisma.$queryRaw``}
        ${filter.startDate ? this.prisma.$queryRaw`AND timestamp >= ${filter.startDate}` : this.prisma.$queryRaw``}
        ${filter.endDate ? this.prisma.$queryRaw`AND timestamp <= ${filter.endDate}` : this.prisma.$queryRaw``}
        ORDER BY timestamp DESC
        LIMIT ${filter.limit || 100}
        OFFSET ${filter.offset || 0}
      `,
      this.prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM "AuditLog"
        WHERE "tenantId" = ${filter.tenantId}
        ${filter.userId ? this.prisma.$queryRaw`AND "userId" = ${filter.userId}` : this.prisma.$queryRaw``}
        ${filter.action ? this.prisma.$queryRaw`AND action = ${filter.action}` : this.prisma.$queryRaw``}
        ${filter.entityType ? this.prisma.$queryRaw`AND "entityType" = ${filter.entityType}` : this.prisma.$queryRaw``}
        ${filter.startDate ? this.prisma.$queryRaw`AND timestamp >= ${filter.startDate}` : this.prisma.$queryRaw``}
        ${filter.endDate ? this.prisma.$queryRaw`AND timestamp <= ${filter.endDate}` : this.prisma.$queryRaw``}
      `,
    ]);

    return {
      logs,
      total: Number(total[0]?.count || 0),
      limit: filter.limit || 100,
      offset: filter.offset || 0,
    };
  }

  async exportToCSV(filter: AuditLogFilter): Promise<string> {
    const result = await this.query({ ...filter, limit: 10000 });
    
    const headers = ['Timestamp', 'User', 'Action', 'Entity Type', 'Entity ID', 'IP Address'];
    const rows = (result.logs as any[]).map((log) => [
      new Date(log.timestamp).toISOString(),
      log.userId || 'System',
      log.action,
      log.entityType,
      log.entityId || '',
      log.ipAddress || '',
    ]);

    const csv = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n');

    return csv;
  }

  async getStats(tenantId: string, days: number = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const stats = await this.prisma.$queryRaw<any[]>`
      SELECT 
        action,
        "entityType",
        COUNT(*) as count
      FROM "AuditLog"
      WHERE "tenantId" = ${tenantId}
        AND timestamp >= ${startDate}
      GROUP BY action, "entityType"
      ORDER BY count DESC
    `;

    const userActivity = await this.prisma.$queryRaw<any[]>`
      SELECT 
        "userId",
        COUNT(*) as count
      FROM "AuditLog"
      WHERE "tenantId" = ${tenantId}
        AND timestamp >= ${startDate}
        AND "userId" IS NOT NULL
      GROUP BY "userId"
      ORDER BY count DESC
      LIMIT 10
    `;

    return {
      actionsByType: stats,
      topUsers: userActivity,
      period: `${days} days`,
    };
  }
}
