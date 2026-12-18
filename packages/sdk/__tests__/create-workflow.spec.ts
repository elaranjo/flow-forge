import { createWorkflow } from '../src/create-workflow';

describe('createWorkflow()', () => {
  describe('factory creation', () => {
    it('should create a workflow with valid config', () => {
      const steps = jest.fn().mockResolvedValue({ done: true });

      const wf = createWorkflow({
        id: 'test-workflow',
        name: 'Test Workflow',
        trigger: { event: 'test.event' },
        steps,
      });

      expect(wf.id).toBe('test-workflow');
      expect(wf.name).toBe('Test Workflow');
      expect(wf.trigger).toEqual({ event: 'test.event' });
      expect(typeof wf.execute).toBe('function');
    });

    it('should default name to id when name is not provided', () => {
      const wf = createWorkflow({
        id: 'my-workflow',
        trigger: { event: 'x' },
        steps: async () => {},
      });

      expect(wf.name).toBe('my-workflow');
    });
  });

  describe('validation', () => {
    it('should throw when id is empty', () => {
      expect(() =>
        createWorkflow({
          id: '',
          trigger: { event: 'x' },
          steps: async () => {},
        } as any)
      ).toThrow('Workflow id is required');
    });

    it('should throw when trigger is missing', () => {
      expect(() =>
        createWorkflow({
          id: 'test',
          trigger: undefined as any,
          steps: async () => {},
        })
      ).toThrow('Workflow trigger is required');
    });

    it('should throw when steps function is missing', () => {
      expect(() =>
        createWorkflow({
          id: 'test',
          trigger: { event: 'x' },
          steps: undefined as any,
        })
      ).toThrow('Workflow steps function is required');
    });
  });

  describe('trigger types', () => {
    it('should support event triggers with optional filter', () => {
      const wf = createWorkflow({
        id: 'evt',
        trigger: {
          event: 'lead.created',
          filter: { status: 'new', source: 'web' },
        },
        steps: async () => {},
      });

      const trigger = wf.trigger as { event: string; filter?: Record<string, any> };
      expect(trigger.event).toBe('lead.created');
      expect(trigger.filter).toEqual({ status: 'new', source: 'web' });
    });

    it('should support event triggers without filter', () => {
      const wf = createWorkflow({
        id: 'evt-no-filter',
        trigger: { event: 'deal.updated' },
        steps: async () => {},
      });

      const trigger = wf.trigger as { event: string };
      expect(trigger.event).toBe('deal.updated');
    });

    it('should support schedule triggers', () => {
      const wf = createWorkflow({
        id: 'sch',
        trigger: { schedule: '0 9 * * 1' },
        steps: async () => {},
      });

      const trigger = wf.trigger as { schedule: string };
      expect(trigger.schedule).toBe('0 9 * * 1');
    });
  });

  describe('execute()', () => {
    it('should inject step helpers into execution context', async () => {
      const steps = jest.fn().mockResolvedValue({ ok: true });

      const wf = createWorkflow({
        id: 'wf',
        trigger: { event: 'e' },
        steps,
      });

      const result = await wf.execute({
        event: { data: 1 },
        workflowId: 'wf-1',
        executionId: 'exec-1',
        tenantId: 'tenant-1',
        userId: 'user-1',
      });

      expect(steps).toHaveBeenCalledTimes(1);

      const contextArg = steps.mock.calls[0][0];
      expect(contextArg.workflowId).toBe('wf-1');
      expect(contextArg.executionId).toBe('exec-1');
      expect(contextArg.tenantId).toBe('tenant-1');
      expect(contextArg.userId).toBe('user-1');
      expect(contextArg.event).toEqual({ data: 1 });
      expect(contextArg.step).toBeDefined();
      expect(typeof contextArg.step.run).toBe('function');
      expect(typeof contextArg.step.sendEmail).toBe('function');
      expect(typeof contextArg.step.waitFor).toBe('function');
      expect(typeof contextArg.step.condition).toBe('function');
      expect(typeof contextArg.step.webhook).toBe('function');

      expect(result.success).toBe(true);
      expect(result.result).toEqual({ ok: true });
      expect(typeof result.duration).toBe('number');
    });

    it('should record execution timing (startedAt, completedAt) via duration', async () => {
      const steps = jest.fn().mockResolvedValue({});

      const wf = createWorkflow({
        id: 'timed',
        trigger: { event: 'e' },
        steps,
      });

      const result = await wf.execute({
        event: {},
        workflowId: 'wf-1',
        executionId: 'exec-1',
        tenantId: 't-1',
      });

      expect(result.duration).toBeGreaterThanOrEqual(0);
      expect(result.success).toBe(true);
    });

    it('should propagate errors thrown from steps', async () => {
      const steps = jest.fn().mockRejectedValue(new Error('step exploded'));

      const wf = createWorkflow({
        id: 'failing',
        trigger: { event: 'e' },
        steps,
      });

      await expect(
        wf.execute({
          event: {},
          workflowId: 'wf-1',
          executionId: 'exec-1',
          tenantId: 't-1',
        })
      ).rejects.toThrow('step exploded');
    });

    it('should propagate apiUrl/apiKey options so remote steps can call the API', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
      });
      const originalFetch = (globalThis as any).fetch;
      (globalThis as any).fetch = fetchMock;

      const wf = createWorkflow({
        id: 'remote',
        trigger: { event: 'e' },
        steps: async ({ step }) => {
          await step.sendEmail('welcome', {
            to: 'user@example.com',
            subject: 'Hi',
            body: 'Hello',
          });
        },
      });

      try {
        await wf.execute(
          {
            event: {},
            workflowId: 'wf-1',
            executionId: 'exec-1',
            tenantId: 't-1',
          },
          { apiUrl: 'https://api.example.com', apiKey: 'secret-key' }
        );

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://api.example.com/api/workflows/actions/email');
        expect(init.method).toBe('POST');
        expect(init.headers.Authorization).toBe('Bearer secret-key');
      } finally {
        (globalThis as any).fetch = originalFetch;
      }
    });

    it('should throw when a remote step runs without credentials', async () => {
      const wf = createWorkflow({
        id: 'no-creds',
        trigger: { event: 'e' },
        steps: async ({ step }) => {
          await step.sendEmail('welcome', {
            to: 'user@example.com',
            subject: 'Hi',
            body: 'Hello',
          });
        },
      });

      await expect(
        wf.execute({
          event: {},
          workflowId: 'wf-1',
          executionId: 'exec-1',
          tenantId: 't-1',
        })
      ).rejects.toThrow('apiUrl and apiKey');
    });
  });
});
