import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface ComplianceReport {
  reportType: 'SOC2' | 'GDPR';
  tenantId: string;
  period: {
    start: Date;
    end: Date;
  };
  summary: {
    totalEvents: number;
    criticalEvents: number;
    errorEvents: number;
    warningEvents: number;
    infoEvents: number;
  };
  sections: ComplianceSection[];
  generatedAt: Date;
}

export interface ComplianceSection {
  title: string;
  description: string;
  events: any[];
  findings: string[];
  recommendations: string[];
}

@Injectable()
export class AuditLogComplianceService {
  private readonly logger = new Logger(AuditLogComplianceService.name);

  constructor(private prisma: PrismaService) {}

  async generateSOC2Report(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<ComplianceReport> {
    this.logger.log(`Generating SOC2 report for tenant ${tenantId}`);

    const logs = await this.prisma.auditLog.findMany({
      where: {
        tenantId,
        soc2Relevant: true,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    const summary = this.calculateSummary(logs);

    const sections: ComplianceSection[] = [
      await this.generateAccessControlSection(logs),
      await this.generateChangeManagementSection(logs),
      await this.generateSecurityIncidentsSection(logs),
      await this.generateDataProtectionSection(logs),
    ];

    return {
      reportType: 'SOC2',
      tenantId,
      period: { start: startDate, end: endDate },
      summary,
      sections,
      generatedAt: new Date(),
    };
  }

  async generateGDPRReport(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<ComplianceReport> {
    this.logger.log(`Generating GDPR report for tenant ${tenantId}`);

    const logs = await this.prisma.auditLog.findMany({
      where: {
        tenantId,
        gdprRelevant: true,
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    const summary = this.calculateSummary(logs);

    const sections: ComplianceSection[] = [
      await this.generateDataAccessSection(logs),
      await this.generateDataDeletionSection(logs),
      await this.generateConsentManagementSection(logs),
      await this.generateDataBreachSection(logs),
    ];

    return {
      reportType: 'GDPR',
      tenantId,
      period: { start: startDate, end: endDate },
      summary,
      sections,
      generatedAt: new Date(),
    };
  }

  private calculateSummary(logs: any[]) {
    return {
      totalEvents: logs.length,
      criticalEvents: logs.filter((l) => l.severity === 'CRITICAL').length,
      errorEvents: logs.filter((l) => l.severity === 'ERROR').length,
      warningEvents: logs.filter((l) => l.severity === 'WARNING').length,
      infoEvents: logs.filter((l) => l.severity === 'INFO').length,
    };
  }

  private async generateAccessControlSection(logs: any[]): Promise<ComplianceSection> {
    const accessLogs = logs.filter((l) =>
      ['user.login', 'user.logout', 'user.access_denied', 'permission.changed'].includes(
        l.action,
      ),
    );

    const findings: string[] = [];
    const recommendations: string[] = [];

    const failedLogins = accessLogs.filter((l) => l.action === 'user.access_denied');
    if (failedLogins.length > 100) {
      findings.push(`High number of failed login attempts detected: ${failedLogins.length}`);
      recommendations.push('Review and strengthen authentication policies');
    }

    return {
      title: 'Access Control (CC6.1)',
      description: 'Logical and physical access controls',
      events: accessLogs,
      findings,
      recommendations,
    };
  }

  private async generateChangeManagementSection(logs: any[]): Promise<ComplianceSection> {
    const changeLogs = logs.filter((l) =>
      l.action.includes('update') || l.action.includes('delete') || l.action.includes('create'),
    );

    const findings: string[] = [];
    const recommendations: string[] = [];

    const criticalChanges = changeLogs.filter((l) => l.severity === 'CRITICAL');
    if (criticalChanges.length > 0) {
      findings.push(`${criticalChanges.length} critical changes detected`);
      recommendations.push('Ensure all critical changes have proper approval workflow');
    }

    return {
      title: 'Change Management (CC8.1)',
      description: 'System changes and configuration management',
      events: changeLogs,
      findings,
      recommendations,
    };
  }

  private async generateSecurityIncidentsSection(logs: any[]): Promise<ComplianceSection> {
    const securityLogs = logs.filter(
      (l) => l.severity === 'CRITICAL' || l.severity === 'ERROR',
    );

    const findings: string[] = [];
    const recommendations: string[] = [];

    if (securityLogs.length > 0) {
      findings.push(`${securityLogs.length} security-related events detected`);
      recommendations.push('Review and investigate all critical and error events');
    }

    return {
      title: 'Security Incidents (CC7.3)',
      description: 'Detection and response to security incidents',
      events: securityLogs,
      findings,
      recommendations,
    };
  }

  private async generateDataProtectionSection(logs: any[]): Promise<ComplianceSection> {
    const dataLogs = logs.filter((l) =>
      ['data.export', 'data.backup', 'data.restore', 'encryption.key_rotation'].includes(
        l.action,
      ),
    );

    return {
      title: 'Data Protection (CC6.7)',
      description: 'Data encryption and protection measures',
      events: dataLogs,
      findings: [],
      recommendations: ['Ensure regular encryption key rotation'],
    };
  }

  private async generateDataAccessSection(logs: any[]): Promise<ComplianceSection> {
    const accessLogs = logs.filter((l) =>
      ['data.access', 'data.export', 'user.data_request'].includes(l.action),
    );

    const findings: string[] = [];
    const recommendations: string[] = [];

    const dataExports = accessLogs.filter((l) => l.action === 'data.export');
    if (dataExports.length > 0) {
      findings.push(`${dataExports.length} data export requests processed`);
      recommendations.push('Verify all data exports comply with GDPR Article 20');
    }

    return {
      title: 'Right to Access (GDPR Art. 15)',
      description: 'Data subject access requests',
      events: accessLogs,
      findings,
      recommendations,
    };
  }

  private async generateDataDeletionSection(logs: any[]): Promise<ComplianceSection> {
    const deletionLogs = logs.filter((l) =>
      ['data.delete', 'user.delete', 'data.anonymize'].includes(l.action),
    );

    const findings: string[] = [];
    const recommendations: string[] = [];

    if (deletionLogs.length > 0) {
      findings.push(`${deletionLogs.length} data deletion requests processed`);
      recommendations.push('Ensure deletions comply with GDPR Article 17 (Right to be Forgotten)');
    }

    return {
      title: 'Right to Erasure (GDPR Art. 17)',
      description: 'Data deletion and anonymization',
      events: deletionLogs,
      findings,
      recommendations,
    };
  }

  private async generateConsentManagementSection(logs: any[]): Promise<ComplianceSection> {
    const consentLogs = logs.filter((l) =>
      ['consent.granted', 'consent.revoked', 'consent.updated'].includes(l.action),
    );

    return {
      title: 'Consent Management (GDPR Art. 7)',
      description: 'User consent tracking and management',
      events: consentLogs,
      findings: [],
      recommendations: ['Maintain clear audit trail of all consent changes'],
    };
  }

  private async generateDataBreachSection(logs: any[]): Promise<ComplianceSection> {
    const breachLogs = logs.filter((l) =>
      ['security.breach', 'data.unauthorized_access', 'security.incident'].includes(l.action),
    );

    const findings: string[] = [];
    const recommendations: string[] = [];

    if (breachLogs.length > 0) {
      findings.push(`${breachLogs.length} potential data breach incidents detected`);
      recommendations.push('Ensure all breaches are reported within 72 hours (GDPR Article 33)');
    }

    return {
      title: 'Data Breach Notification (GDPR Art. 33)',
      description: 'Security breach detection and notification',
      events: breachLogs,
      findings,
      recommendations,
    };
  }
}
