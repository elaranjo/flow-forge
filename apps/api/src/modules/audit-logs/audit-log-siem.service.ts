import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogFilter } from './audit-logs.service';

export enum SIEMFormat {
  SPLUNK = 'splunk',
  DATADOG = 'datadog',
  CEF = 'cef', // Common Event Format
  LEEF = 'leef', // Log Event Extended Format
  JSON = 'json',
}

@Injectable()
export class AuditLogSIEMService {
  private readonly logger = new Logger(AuditLogSIEMService.name);

  constructor(private prisma: PrismaService) {}

  async exportToSIEM(filter: AuditLogFilter, format: SIEMFormat): Promise<string> {
    const logs = await this.queryLogs(filter);

    switch (format) {
      case SIEMFormat.SPLUNK:
        return this.formatForSplunk(logs);
      case SIEMFormat.DATADOG:
        return this.formatForDatadog(logs);
      case SIEMFormat.CEF:
        return this.formatForCEF(logs);
      case SIEMFormat.LEEF:
        return this.formatForLEEF(logs);
      case SIEMFormat.JSON:
      default:
        return this.formatForJSON(logs);
    }
  }

  private async queryLogs(filter: AuditLogFilter) {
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

    return this.prisma.auditLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: filter.limit || 10000,
      skip: filter.offset || 0,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });
  }

  private formatForSplunk(logs: any[]): string {
    return logs
      .map((log) => {
        const event = {
          time: new Date(log.timestamp).getTime() / 1000,
          host: 'flowforge',
          source: 'audit_log',
          sourcetype: 'flowforge:audit',
          event: {
            id: log.id,
            tenant_id: log.tenantId,
            user_id: log.userId,
            user_email: log.user?.email,
            action: log.action,
            entity_type: log.entityType,
            entity_id: log.entityId,
            severity: log.severity,
            ip_address: log.ipAddress,
            user_agent: log.userAgent,
            gdpr_relevant: log.gdprRelevant,
            soc2_relevant: log.soc2Relevant,
            metadata: log.metadata,
          },
        };
        return JSON.stringify(event);
      })
      .join('\n');
  }

  private formatForDatadog(logs: any[]): string {
    return logs
      .map((log) => {
        const event = {
          ddsource: 'flowforge',
          ddtags: `env:production,tenant:${log.tenantId},severity:${log.severity}`,
          hostname: 'flowforge',
          message: `${log.action} on ${log.entityType}`,
          service: 'audit-log',
          timestamp: new Date(log.timestamp).getTime(),
          attributes: {
            audit_id: log.id,
            tenant_id: log.tenantId,
            user_id: log.userId,
            user_email: log.user?.email,
            action: log.action,
            entity_type: log.entityType,
            entity_id: log.entityId,
            severity: log.severity,
            ip_address: log.ipAddress,
            user_agent: log.userAgent,
            gdpr_relevant: log.gdprRelevant,
            soc2_relevant: log.soc2Relevant,
            metadata: log.metadata,
          },
        };
        return JSON.stringify(event);
      })
      .join('\n');
  }

  private formatForCEF(logs: any[]): string {
    // CEF Format: CEF:Version|Device Vendor|Device Product|Device Version|Signature ID|Name|Severity|Extension
    return logs
      .map((log) => {
        const severity = this.mapSeverityToCEF(log.severity);
        const extensions = [
          `src=${log.ipAddress || 'unknown'}`,
          `suser=${log.user?.email || 'system'}`,
          `act=${log.action}`,
          `cat=${log.entityType}`,
          `cs1Label=EntityId cs1=${log.entityId || ''}`,
          `cs2Label=TenantId cs2=${log.tenantId}`,
          `cs3Label=GDPR cs3=${log.gdprRelevant}`,
          `cs4Label=SOC2 cs4=${log.soc2Relevant}`,
        ].join(' ');

        return `CEF:0|FlowForge|AuditLog|1.0|${log.action}|${log.action} on ${log.entityType}|${severity}|${extensions}`;
      })
      .join('\n');
  }

  private formatForLEEF(logs: any[]): string {
    // LEEF Format: LEEF:Version|Vendor|Product|Version|EventID|
    return logs
      .map((log) => {
        const fields = [
          `devTime=${new Date(log.timestamp).toISOString()}`,
          `src=${log.ipAddress || 'unknown'}`,
          `usrName=${log.user?.email || 'system'}`,
          `cat=${log.action}`,
          `sev=${this.mapSeverityToLEEF(log.severity)}`,
          `tenantId=${log.tenantId}`,
          `entityType=${log.entityType}`,
          `entityId=${log.entityId || ''}`,
          `gdpr=${log.gdprRelevant}`,
          `soc2=${log.soc2Relevant}`,
        ].join('\t');

        return `LEEF:2.0|FlowForge|AuditLog|1.0|${log.action}|${fields}`;
      })
      .join('\n');
  }

  private formatForJSON(logs: any[]): string {
    const events = logs.map((log) => ({
      id: log.id,
      timestamp: log.timestamp,
      tenant_id: log.tenantId,
      user: {
        id: log.userId,
        email: log.user?.email,
        name: log.user?.name,
      },
      action: log.action,
      entity: {
        type: log.entityType,
        id: log.entityId,
      },
      severity: log.severity,
      compliance: {
        gdpr: log.gdprRelevant,
        soc2: log.soc2Relevant,
      },
      context: {
        ip_address: log.ipAddress,
        user_agent: log.userAgent,
      },
      metadata: log.metadata,
    }));

    return JSON.stringify(events, null, 2);
  }

  private mapSeverityToCEF(severity: string): number {
    const map: Record<string, number> = {
      INFO: 3,
      WARNING: 5,
      ERROR: 7,
      CRITICAL: 10,
    };
    return map[severity] || 3;
  }

  private mapSeverityToLEEF(severity: string): number {
    const map: Record<string, number> = {
      INFO: 1,
      WARNING: 3,
      ERROR: 5,
      CRITICAL: 7,
    };
    return map[severity] || 1;
  }
}
