import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { hasPermission } from './permissions';

// ---------------------------------------------------------------------------
// CRM Domain Logic & State Machine Helpers
// ---------------------------------------------------------------------------

type LeadStatus = 'NEW' | 'IN_PROGRESS' | 'CONVERTED' | 'ARCHIVED' | 'REJECTED';
type DealStatus = 'QUALIFIED' | 'PROPOSAL' | 'NEGOTIATION' | 'WON' | 'LOST';

function canTransitionLeadStatus(current: LeadStatus, next: LeadStatus): boolean {
  if (current === 'CONVERTED') {
    // Converted leads cannot transition to any other status
    return false;
  }
  if (current === 'ARCHIVED' && next !== 'NEW') {
    return false;
  }
  return true;
}

function calculateLeadScore(lead: {
  email?: string | null;
  company?: string | null;
  dealsCount?: number;
  tasksCount?: number;
  tagsCount?: number;
  notesCount?: number;
  status: LeadStatus;
}): number {
  let score = 0;
  if (lead.email) score += 10;
  if (lead.company) score += 10;
  if (lead.dealsCount) score += lead.dealsCount * 5;
  if (lead.tasksCount) score += lead.tasksCount * 3;
  if (lead.tagsCount) score += lead.tagsCount * 2;
  if (lead.notesCount) score += lead.notesCount * 1;
  if (lead.status === 'CONVERTED') score += 20;
  if (lead.status === 'IN_PROGRESS') score += 5;
  return score;
}

function calculateCrmMetrics(deals: Array<{ status: DealStatus; value: number }>) {
  const totalDeals = deals.length;
  const totalValue = deals.reduce((acc, d) => acc + d.value, 0);
  const wonDeals = deals.filter((d) => d.status === 'WON').length;
  const lostDeals = deals.filter((d) => d.status === 'LOST').length;
  const closedDeals = wonDeals + lostDeals;
  const winRate = closedDeals > 0 ? (wonDeals / closedDeals) * 100 : 0;
  const averageValue = totalDeals > 0 ? totalValue / totalDeals : 0;

  return {
    totalDeals,
    totalValue,
    wonDeals,
    lostDeals,
    winRate,
    averageValue,
  };
}

function getStageColor(index: number): string {
  const stageColorPalette = [
    'bg-brand-primary/10 text-brand-primary border-brand-primary/30',
    'bg-brand-secondary/15 text-brand-secondary border-brand-secondary/30',
    'bg-brand-accent-surface text-brand-accent-foreground border-brand-accent/30',
    'bg-brand-warning-surface text-brand-warning-foreground border-brand-warning/30',
    'bg-brand-success-surface text-brand-success-foreground border-brand-success/30',
    'bg-brand-danger-surface text-brand-danger-foreground border-brand-danger/30',
    'bg-brand-surface-muted text-brand-foreground border-brand-border',
  ];
  return stageColorPalette[index % stageColorPalette.length];
}

// ---------------------------------------------------------------------------
// Test Suite: CRM Module User Experience & Business Logic
// ---------------------------------------------------------------------------

describe('CRM Flow & Domain Logic Validation', () => {
  describe('Lead Lifecycle & Scoring Engine', () => {
    test('should calculate correct lead score based on engagement signals', () => {
      // Basic lead with only email
      const basicScore = calculateLeadScore({
        email: 'contato@cliente.com',
        status: 'NEW',
      });
      assert.equal(basicScore, 10);

      // Enriched lead with company and status in progress
      const enrichedScore = calculateLeadScore({
        email: 'contato@cliente.com',
        company: 'Acme Brasil Ltda',
        status: 'IN_PROGRESS',
        tagsCount: 2,
        notesCount: 3,
        tasksCount: 1,
      });
      // 10 (email) + 10 (company) + 5 (in_progress) + 4 (2 tags) + 3 (3 notes) + 3 (1 task) = 35
      assert.equal(enrichedScore, 35);

      // Converted lead receives +20 bonus
      const convertedScore = calculateLeadScore({
        email: 'contato@cliente.com',
        company: 'Acme Brasil Ltda',
        status: 'CONVERTED',
        dealsCount: 1, // +5
      });
      // 10 + 10 + 20 + 5 = 45
      assert.equal(convertedScore, 45);
    });

    test('should prevent invalid lead status transitions', () => {
      // Normal progression
      assert.equal(canTransitionLeadStatus('NEW', 'IN_PROGRESS'), true);
      assert.equal(canTransitionLeadStatus('IN_PROGRESS', 'CONVERTED'), true);

      // Converted lead is frozen and cannot be reverted or changed
      assert.equal(canTransitionLeadStatus('CONVERTED', 'NEW'), false);
      assert.equal(canTransitionLeadStatus('CONVERTED', 'IN_PROGRESS'), false);
      assert.equal(canTransitionLeadStatus('CONVERTED', 'ARCHIVED'), false);
    });
  });

  describe('Deals & Pipeline Metrics Engine', () => {
    test('should accurately calculate sales pipeline KPI totals and win rate', () => {
      const sampleDeals: Array<{ status: DealStatus; value: number }> = [
        { status: 'WON', value: 150000 },
        { status: 'LOST', value: 50000 },
        { status: 'NEGOTIATION', value: 80000 },
        { status: 'PROPOSAL', value: 45000 },
        { status: 'QUALIFIED', value: 25000 },
      ];

      const metrics = calculateCrmMetrics(sampleDeals);

      assert.equal(metrics.totalDeals, 5);
      assert.equal(metrics.totalValue, 350000);
      assert.equal(metrics.wonDeals, 1);
      assert.equal(metrics.lostDeals, 1);
      assert.equal(metrics.averageValue, 70000);
      // Closed deals = 1 won + 1 lost = 2. Win rate = 1 / 2 = 50.0%
      assert.equal(metrics.winRate, 50);
    });

    test('should assign deterministic stage colors across pipeline columns', () => {
      assert.ok(getStageColor(0).includes('text-brand-primary'));
      assert.ok(getStageColor(1).includes('text-brand-secondary'));
      assert.ok(getStageColor(4).includes('text-brand-success'));
      assert.ok(getStageColor(5).includes('text-brand-danger'));
      // Wraps around smoothly
      assert.equal(getStageColor(0), getStageColor(7));
    });
  });

  describe('Sales Role Permissions (RBAC)', () => {
    test('sales MANAGER should have full rights to manage leads, deals, contacts, companies and workflows', () => {
      assert.equal(hasPermission('MANAGER', 'leads.create'), true);
      assert.equal(hasPermission('MANAGER', 'leads.edit'), true);
      assert.equal(hasPermission('MANAGER', 'leads.delete'), true);
      assert.equal(hasPermission('MANAGER', 'deals.create'), true);
      assert.equal(hasPermission('MANAGER', 'deals.edit'), true);
      assert.equal(hasPermission('MANAGER', 'deals.delete'), true);
      assert.equal(hasPermission('MANAGER', 'companies.create'), true);
      assert.equal(hasPermission('MANAGER', 'contacts.create'), true);
      assert.equal(hasPermission('MANAGER', 'tasks.create'), true);
      assert.equal(hasPermission('MANAGER', 'tasks.assign'), true);
      assert.equal(hasPermission('MANAGER', 'workflows.create'), true);

      // But MANAGER cannot tamper with root platform panel or tenant billing/sso settings
      assert.equal(hasPermission('MANAGER', 'admin.panel'), false);
      assert.equal(hasPermission('MANAGER', 'settings.users'), false);
    });

    test('sales MEMBER (common user/SDR) should create leads, deals, contacts, tasks but cannot delete entities or alter settings', () => {
      assert.equal(hasPermission('MEMBER', 'leads.create'), true);
      assert.equal(hasPermission('MEMBER', 'leads.edit'), true);
      assert.equal(hasPermission('MEMBER', 'deals.create'), true);
      assert.equal(hasPermission('MEMBER', 'deals.edit'), true);
      assert.equal(hasPermission('MEMBER', 'contacts.create'), true);
      assert.equal(hasPermission('MEMBER', 'tasks.create'), true);

      // Security boundaries for common user
      assert.equal(hasPermission('MEMBER', 'leads.delete'), false);
      assert.equal(hasPermission('MEMBER', 'deals.delete'), false);
      assert.equal(hasPermission('MEMBER', 'admin.panel'), false);
      assert.equal(hasPermission('MEMBER', 'settings.view'), false);
    });

    test('VIEWER role should only view and have 0 write permissions in CRM', () => {
      assert.equal(hasPermission('VIEWER', 'leads.view'), true);
      assert.equal(hasPermission('VIEWER', 'deals.view'), true);
      assert.equal(hasPermission('VIEWER', 'leads.create'), false);
      assert.equal(hasPermission('VIEWER', 'deals.create'), false);
      assert.equal(hasPermission('VIEWER', 'deals.delete'), false);
    });
  });
});
