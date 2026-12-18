const prompts = require('prompts') as any;

jest.mock('fs-extra');
const fse = require('fs-extra') as any;

import { createWorkflowCommand } from '../src/commands/workflow-create';

function givenConfirm(value: boolean) {
  prompts.__setNextResponse({ confirm: value });
}

describe('workflow:create command', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation((() => {
      throw new Error('process.exit called');
    }) as any);

    fse.existsSync.mockImplementation((fp: string) => {
      if (typeof fp !== 'string') return false;
      if (fp.endsWith('workflows')) return true;
      return false;
    });

    fse.writeFile.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function getWrittenContent(): string {
    const writeCall = (fse.writeFile as jest.Mock).mock.calls.find(
      ([fp]: any) => typeof fp === 'string' && fp.endsWith('.ts')
    );
    return writeCall ? writeCall[1] : '';
  }

  describe('basic template', () => {
    it('should generate a basic workflow', async () => {
      givenConfirm(true);
      await createWorkflowCommand('my-workflow', { template: 'basic' });

      const code = getWrittenContent();
      expect(code).toContain('import { createWorkflow }');
      expect(code).toContain("id: 'my-workflow'");
      expect(code).toContain('export const myWorkflow');
      expect(code).toContain("event: 'custom.event'");
      expect(code).toContain("step.run('process'");
    });
  });

  describe('lead-nurture template', () => {
    it('should generate a lead-nurture template', async () => {
      givenConfirm(true);
      await createWorkflowCommand('lead-nurture', { template: 'lead-nurture' });

      const code = getWrittenContent();
      expect(code).toContain("event: 'lead.created'");
      expect(code).toContain("sendEmail('welcome'");
      expect(code).toContain("waitFor('3 days'");
      expect(code).toContain("sendEmail('follow-up'");
      expect(code).toContain("waitFor('7 days'");
      expect(code).toContain("run('calculate-score'");
      expect(code).toContain("sendNotification('high-score'");
      expect(code).toContain('Math.random()');
    });
  });

  describe('deal-won template', () => {
    it('should generate a deal-won template', async () => {
      givenConfirm(true);
      await createWorkflowCommand('deal-won-test', { template: 'deal-won' });

      const code = getWrittenContent();
      expect(code).toContain("event: 'deal.status.changed'");
      expect(code).toContain("filter: { status: 'WON' }");
      expect(code).toContain("createTask('onboarding'");
      expect(code).toContain("priority: 'HIGH'");
      expect(code).toContain("sendEmail('congratulations'");
      expect(code).toContain("webhook('crm-sync'");
      expect(code).toContain('process.env.CRM_WEBHOOK_URL');
    });
  });

  describe('scheduled template', () => {
    it('should generate a scheduled template', async () => {
      givenConfirm(true);
      await createWorkflowCommand('weekly-report', { template: 'scheduled' });

      const code = getWrittenContent();
      expect(code).toContain('trigger: {');
      expect(code).toContain("schedule: '0 9 * * 1'");
      expect(code).toContain("sendEmail('weekly-report'");
      expect(code).toContain('totalDeals: 42');
      expect(code).toContain('revenue: 150000');
      expect(code).toContain('conversionRate: 23.5');
    });
  });

  describe('validation', () => {
    it('should return early when workflows dir does not exist', async () => {
      fse.existsSync.mockReturnValue(false);

      await createWorkflowCommand('no-dir', { template: 'basic' });

      expect(fse.writeFile).not.toHaveBeenCalled();
    });

    it('should return early when template is unknown', async () => {
      await createWorkflowCommand('bad-template', { template: 'nonexistent' });

      expect(fse.writeFile).not.toHaveBeenCalled();
    });

    it('should return early when user cancels confirmation', async () => {
      givenConfirm(false);

      await createWorkflowCommand('cancelled', { template: 'basic' });

      expect(fse.writeFile).not.toHaveBeenCalled();
    });

    it('should return early when file already exists', async () => {
      fse.existsSync.mockImplementation((fp: string) => {
        if (typeof fp !== 'string') return false;
        return true;
      });
      givenConfirm(true);

      await createWorkflowCommand('existing', { template: 'basic' });

      expect(fse.writeFile).not.toHaveBeenCalled();
    });

    it('should report error on write failure', async () => {
      fse.existsSync.mockImplementation((fp: string) => {
        if (typeof fp !== 'string') return false;
        if (fp.endsWith('workflows')) return true;
        return false;
      });
      givenConfirm(true);
      fse.writeFile.mockRejectedValue(new Error('disk full'));

      await expect(
        createWorkflowCommand('fail-write', { template: 'basic' })
      ).rejects.toThrow('process.exit called');
    });
  });
});
