import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter, protectedProcedure, requireRootRole } from '../../trpc/trpc';
import { AuditLogsService } from './audit-logs.service';
import { AuditLogRetentionService } from './audit-log-retention.service';
import { AuditLogSIEMService, SIEMFormat } from './audit-log-siem.service';
import { AuditLogComplianceService } from './audit-log-compliance.service';
import { Injectable } from '@nestjs/common';

const queryAuditLogsSchema = z.object({
  userId: z.string().optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
  limit: z.number().min(1).max(1000).optional(),
  offset: z.number().min(0).optional(),
});

const exportAuditLogsSchema = z.object({
  userId: z.string().optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
});

const getStatsSchema = z.object({
  days: z.number().min(1).max(365).optional(),
});

const updateRetentionPolicySchema = z.object({
  tenantId: z.string().cuid(),
  defaultRetentionDays: z.number().min(1).max(3650).optional(),
  gdprRetentionDays: z.number().min(1).max(3650).optional(),
  soc2RetentionDays: z.number().min(1).max(3650).optional(),
});

const approveRetentionPolicySchema = z.object({
  tenantId: z.string().cuid(),
  policyVersion: z.string().trim().min(1).max(80),
  approvalReference: z.string().trim().min(1).max(255),
});

const exportToSIEMSchema = z.object({
  format: z.enum(['splunk', 'datadog', 'cef', 'leef', 'json']),
  userId: z.string().optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
});

const generateComplianceReportSchema = z.object({
  reportType: z.enum(['SOC2', 'GDPR']),
  startDate: z.date(),
  endDate: z.date(),
});

@Injectable()
export class AuditLogsRouter {
  constructor(
    private auditLogsService: AuditLogsService,
    private retentionService: AuditLogRetentionService,
    private siemService: AuditLogSIEMService,
    private complianceService: AuditLogComplianceService,
  ) {}

  auditLogsRouter = createAuditLogsRouter(
    this.auditLogsService,
    this.retentionService,
    this.siemService,
    this.complianceService,
  );
}

export function createAuditLogsRouter(
  auditLogsService: AuditLogsService,
  retentionService: AuditLogRetentionService,
  siemService: AuditLogSIEMService,
  complianceService: AuditLogComplianceService,
) {
  const retentionPolicyAdminProcedure = protectedProcedure.use(requireRootRole);

  return createTRPCRouter({
    query: crmProtectedProcedure
      .input(queryAuditLogsSchema)
      .query(async ({ input, ctx }) => {
        return auditLogsService.query({
          tenantId: ctx.tenant.id,
          ...input,
        });
      }),

    exportToCSV: crmProtectedProcedure
      .input(exportAuditLogsSchema)
      .mutation(async ({ input, ctx }) => {
        return auditLogsService.exportToCSV({
          tenantId: ctx.tenant.id,
          ...input,
        });
      }),

    getStats: crmProtectedProcedure
      .input(getStatsSchema)
      .query(async ({ input, ctx }) => {
        return auditLogsService.getStats(ctx.tenant.id, input.days);
      }),

    getRetentionPolicy: crmProtectedProcedure
      .query(async ({ ctx }) => {
        return retentionService.getOrCreatePolicy(ctx.tenant.id);
      }),

    updateRetentionPolicy: retentionPolicyAdminProcedure
      .input(updateRetentionPolicySchema)
      .mutation(async ({ input, ctx }) => {
        const { tenantId, ...policy } = input;
        return retentionService.updatePolicy(tenantId, ctx.user.id, policy);
      }),

    approveRetentionPolicy: retentionPolicyAdminProcedure
      .input(approveRetentionPolicySchema)
      .mutation(async ({ input, ctx }) => {
        return retentionService.approvePolicy(
          input.tenantId,
          ctx.user.id,
          input.policyVersion,
          input.approvalReference,
        );
      }),

    getRetentionStats: crmProtectedProcedure
      .query(async ({ ctx }) => {
        return retentionService.getRetentionStats(ctx.tenant.id);
      }),

    exportToSIEM: crmProtectedProcedure
      .input(exportToSIEMSchema)
      .mutation(async ({ input, ctx }) => {
        const { format, ...filter } = input;
        return siemService.exportToSIEM(
          {
            tenantId: ctx.tenant.id,
            ...filter,
          },
          format as SIEMFormat,
        );
      }),

    generateComplianceReport: crmProtectedProcedure
      .input(generateComplianceReportSchema)
      .mutation(async ({ input, ctx }) => {
        if (input.reportType === 'SOC2') {
          return complianceService.generateSOC2Report(
            ctx.tenant.id,
            input.startDate,
            input.endDate,
          );
        } else {
          return complianceService.generateGDPRReport(
            ctx.tenant.id,
            input.startDate,
            input.endDate,
          );
        }
      }),
  });
}
