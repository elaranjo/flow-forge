import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

interface LeadScoringInput {
  leadId: string;
  tenantId: string;
}

export interface LeadScoringResult {
  leadId: string;
  score: number;
  factors: Array<{
    factor: string;
    weight: number;
    value: number;
    contribution: number;
  }>;
  classification: 'hot' | 'warm' | 'cold';
  recommendations: string[];
}

interface BehavioralTriggerInput {
  entityType: 'lead' | 'contact' | 'deal';
  entityId: string;
  tenantId: string;
  events: Array<{
    type: string;
    timestamp: Date;
    metadata?: Record<string, any>;
  }>;
}

export interface BehavioralTriggerResult {
  triggered: boolean;
  triggerType: string;
  confidence: number;
  suggestedActions: string[];
  reasoning: string;
}

interface AnomalyDetectionInput {
  metricType: 'lead_conversion' | 'deal_value' | 'response_time' | 'activity_count';
  tenantId: string;
  timeWindow: 'day' | 'week' | 'month';
}

export interface AnomalyDetectionResult {
  anomalyDetected: boolean;
  metricType: string;
  currentValue: number;
  expectedValue: number;
  deviation: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  recommendations: string[];
}

@Injectable()
export class SmartTriggersService {
  private readonly logger = new Logger(SmartTriggersService.name);

  constructor(private prisma: PrismaService) {}

  async scoreLeadAutomatically(input: LeadScoringInput): Promise<LeadScoringResult> {
    this.logger.log(`Scoring lead ${input.leadId} for tenant ${input.tenantId}`);

    const lead = await this.prisma.lead.findUnique({
      where: { id: input.leadId },
    });

    if (!lead) {
      throw new Error(`Lead ${input.leadId} not found`);
    }

    const factors: Array<{
      factor: string;
      weight: number;
      value: number;
      contribution: number;
    }> = [];

    let totalScore = 0;

    const emailScore = lead.email ? 20 : 0;
    factors.push({
      factor: 'Email provided',
      weight: 0.20,
      value: lead.email ? 100 : 0,
      contribution: emailScore,
    });
    totalScore += emailScore;

    const companyScore = lead.companyId ? 30 : 0;
    factors.push({
      factor: 'Company associated',
      weight: 0.30,
      value: lead.companyId ? 100 : 0,
      contribution: companyScore,
    });
    totalScore += companyScore;

    const existingScore = lead.score || 0;
    const scoreContribution = Math.min(existingScore / 2, 25);
    factors.push({
      factor: 'Existing lead score',
      weight: 0.25,
      value: existingScore,
      contribution: scoreContribution,
    });
    totalScore += scoreContribution;

    const statusScore = lead.status === 'IN_PROGRESS' ? 15 : lead.status === 'NEW' ? 10 : 5;
    factors.push({
      factor: 'Lead status',
      weight: 0.15,
      value: lead.status === 'IN_PROGRESS' ? 100 : lead.status === 'NEW' ? 66 : 33,
      contribution: statusScore,
    });
    totalScore += statusScore;

    const daysSinceCreation = Math.floor((Date.now() - lead.createdAt.getTime()) / (1000 * 60 * 60 * 24));
    const recencyScore = daysSinceCreation < 7 ? 10 : daysSinceCreation < 30 ? 5 : 0;
    factors.push({
      factor: 'Lead recency',
      weight: 0.10,
      value: daysSinceCreation,
      contribution: recencyScore,
    });
    totalScore += recencyScore;

    let classification: 'hot' | 'warm' | 'cold';
    if (totalScore >= 70) {
      classification = 'hot';
    } else if (totalScore >= 40) {
      classification = 'warm';
    } else {
      classification = 'cold';
    }

    const recommendations: string[] = [];
    if (!lead.email) recommendations.push('Collect email address');
    if (!lead.companyId) recommendations.push('Associate with company');
    if (existingScore < 50) recommendations.push('Increase engagement with follow-ups');
    if (daysSinceCreation > 7) recommendations.push('Re-engage with personalized outreach');
    if (classification === 'hot') recommendations.push('Assign to senior sales rep immediately');
    if (classification === 'warm') recommendations.push('Add to nurture campaign');
    if (classification === 'cold') recommendations.push('Consider automated drip campaign');

    return {
      leadId: input.leadId,
      score: Math.round(totalScore),
      factors,
      classification,
      recommendations,
    };
  }

  async detectBehavioralTrigger(input: BehavioralTriggerInput): Promise<BehavioralTriggerResult> {
    this.logger.log(`Detecting behavioral trigger for ${input.entityType} ${input.entityId}`);

    const recentEvents = input.events.filter((e) => {
      const hoursSinceEvent = (Date.now() - e.timestamp.getTime()) / (1000 * 60 * 60);
      return hoursSinceEvent <= 24;
    });

    const emailOpenCount = recentEvents.filter((e) => e.type === 'email_opened').length;
    const linkClickCount = recentEvents.filter((e) => e.type === 'link_clicked').length;
    const pageVisitCount = recentEvents.filter((e) => e.type === 'page_visited').length;
    const formSubmitCount = recentEvents.filter((e) => e.type === 'form_submitted').length;

    let triggered = false;
    let triggerType = 'none';
    let confidence = 0;
    const suggestedActions: string[] = [];
    let reasoning = '';

    if (emailOpenCount >= 3 && linkClickCount >= 2) {
      triggered = true;
      triggerType = 'high_engagement';
      confidence = 0.9;
      reasoning = `${input.entityType} opened ${emailOpenCount} emails and clicked ${linkClickCount} links in the last 24h`;
      suggestedActions.push('Schedule immediate follow-up call');
      suggestedActions.push('Send personalized demo invitation');
      suggestedActions.push('Assign to senior sales rep');
    } else if (pageVisitCount >= 5) {
      triggered = true;
      triggerType = 'high_interest';
      confidence = 0.85;
      reasoning = `${input.entityType} visited ${pageVisitCount} pages in the last 24h`;
      suggestedActions.push('Send targeted content based on visited pages');
      suggestedActions.push('Offer live chat or consultation');
    } else if (formSubmitCount >= 1) {
      triggered = true;
      triggerType = 'intent_signal';
      confidence = 0.95;
      reasoning = `${input.entityType} submitted ${formSubmitCount} form(s) in the last 24h`;
      suggestedActions.push('Immediate response required');
      suggestedActions.push('Qualify and route to appropriate team');
    } else if (emailOpenCount >= 1 && linkClickCount === 0 && pageVisitCount === 0) {
      triggered = true;
      triggerType = 'low_engagement';
      confidence = 0.7;
      reasoning = `${input.entityType} opened emails but no further engagement`;
      suggestedActions.push('Send more compelling content');
      suggestedActions.push('Try different communication channel');
    }

    return {
      triggered,
      triggerType,
      confidence,
      suggestedActions,
      reasoning,
    };
  }

  async detectAnomalies(input: AnomalyDetectionInput): Promise<AnomalyDetectionResult> {
    this.logger.log(`Detecting anomalies for ${input.metricType} in tenant ${input.tenantId}`);

    const now = new Date();
    let startDate: Date;

    switch (input.timeWindow) {
      case 'day':
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
    }

    let currentValue = 0;
    let expectedValue = 0;
    let anomalyDetected = false;
    let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';
    let description = '';
    const recommendations: string[] = [];

    if (input.metricType === 'lead_conversion') {
      const recentLeads = await this.prisma.lead.count({
        where: {
          tenantId: input.tenantId,
          createdAt: { gte: startDate },
        },
      });

      const convertedLeads = await this.prisma.lead.count({
        where: {
          tenantId: input.tenantId,
          createdAt: { gte: startDate },
          status: 'CONVERTED',
        },
      });

      currentValue = recentLeads > 0 ? (convertedLeads / recentLeads) * 100 : 0;
      expectedValue = 15;

      const deviation = ((currentValue - expectedValue) / expectedValue) * 100;

      if (Math.abs(deviation) > 30) {
        anomalyDetected = true;
        severity = Math.abs(deviation) > 50 ? 'critical' : 'high';
        description = `Lead conversion rate is ${currentValue.toFixed(1)}% (expected ~${expectedValue}%)`;
        
        if (currentValue < expectedValue) {
          recommendations.push('Review lead qualification criteria');
          recommendations.push('Analyze sales process bottlenecks');
          recommendations.push('Provide additional sales training');
        } else {
          recommendations.push('Document what is working well');
          recommendations.push('Scale successful strategies');
        }
      }
    } else if (input.metricType === 'deal_value') {
      const deals = await this.prisma.deal.findMany({
        where: {
          tenantId: input.tenantId,
          createdAt: { gte: startDate },
        },
        select: { value: true, currencyCode: true },
      });

      const currencies = new Set(deals.map((deal) => deal.currencyCode));
      if (deals.length > 0 && currencies.size === 1 && !currencies.has(null)) {
        currentValue = deals.reduce((sum, d) => sum + (d.value?.toNumber() ?? 0), 0) / deals.length;
        expectedValue = 50000;

        const deviation = ((currentValue - expectedValue) / expectedValue) * 100;

        if (Math.abs(deviation) > 40) {
          anomalyDetected = true;
          severity = Math.abs(deviation) > 60 ? 'critical' : 'high';
          description = `Average deal value is $${currentValue.toFixed(0)} (expected ~$${expectedValue})`;
          
          if (currentValue < expectedValue) {
            recommendations.push('Focus on higher-value opportunities');
            recommendations.push('Review pricing strategy');
            recommendations.push('Upsell/cross-sell training');
          }
        }
      }
    } else if (input.metricType === 'activity_count') {
      const activityCount = await this.prisma.workflowExecutionLog.count({
        where: {
          execution: {
            workflow: {
              tenantId: input.tenantId,
            },
          },
          timestamp: { gte: startDate },
        },
      });

      currentValue = activityCount;
      expectedValue = input.timeWindow === 'day' ? 50 : input.timeWindow === 'week' ? 300 : 1200;

      const deviation = ((currentValue - expectedValue) / expectedValue) * 100;

      if (deviation < -30) {
        anomalyDetected = true;
        severity = deviation < -50 ? 'critical' : 'high';
        description = `Activity count is ${currentValue} (expected ~${expectedValue})`;
        recommendations.push('Team may be under-utilizing CRM');
        recommendations.push('Check for technical issues');
        recommendations.push('Provide CRM training');
      }
    }

    return {
      anomalyDetected,
      metricType: input.metricType,
      currentValue,
      expectedValue,
      deviation: ((currentValue - expectedValue) / expectedValue) * 100,
      severity,
      description,
      recommendations,
    };
  }
}
