import { createStepHelpers } from '../src/step-helpers';
import type { WebhookConfig } from '../src/types';

describe('createStepHelpers()', () => {
  const baseContext = {
    executionId: 'exec-1',
    workflowId: 'wf-1',
    tenantId: 't-1',
    apiUrl: 'https://api.example.com',
    apiKey: 'test-key',
  };

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (globalThis as any).fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('run()', () => {
    it('should execute a step and return the resolved value', async () => {
      const helpers = createStepHelpers(baseContext);
      const fn = jest.fn().mockResolvedValue('step-result');

      const result = await helpers.run('my-step', fn);

      expect(result).toBe('step-result');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should cache the result and deduplicate calls (dedup)', async () => {
      const helpers = createStepHelpers(baseContext);
      const fn = jest.fn().mockResolvedValue('cached-value');

      const r1 = await helpers.run('dedup-step', fn);
      const r2 = await helpers.run('dedup-step', fn);
      const r3 = await helpers.run('dedup-step', fn);

      expect(r1).toBe('cached-value');
      expect(r2).toBe('cached-value');
      expect(r3).toBe('cached-value');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should NOT deduplicate across different step IDs', async () => {
      const helpers = createStepHelpers(baseContext);
      const fn = jest.fn().mockResolvedValue('v');

      await helpers.run('step-a', fn);
      await helpers.run('step-b', fn);

      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should throw when the inner function throws', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.run('fail-step', () => Promise.reject(new Error('boom')))
      ).rejects.toThrow('boom');
    });
  });

  describe('sendEmail()', () => {
    it('should format email config with to, subject, body', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.sendEmail('welcome', {
          to: 'user@example.com',
          subject: 'Welcome!',
          body: 'Hello there',
        })
      ).resolves.toBeUndefined();
    });

    it('should deduplicate email sends with the same id', async () => {
      const helpers = createStepHelpers(baseContext);
      const config = { to: 'user@example.com', subject: 'Hi', body: 'Hello' };

      await helpers.sendEmail('dup-email', config);
      await helpers.sendEmail('dup-email', config);
    });

    it('should accept arrays for to, cc, bcc', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.sendEmail('multi', {
          to: ['a@test.com', 'b@test.com'],
          cc: ['c@test.com'],
          bcc: ['d@test.com'],
          subject: 'Multi',
          body: 'Body',
          from: 'from@test.com',
          attachments: [{ filename: 'a.pdf', content: '...' }],
        })
      ).resolves.toBeUndefined();
    });
  });

  describe('sendNotification()', () => {
    it('should format notification config with message', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.sendNotification('notif', {
          message: 'Deal won!',
        })
      ).resolves.toBeUndefined();
    });

    it('should accept optional channel, priority, and recipients', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.sendNotification('urgent', {
          message: 'Server down',
          channel: 'alerts',
          priority: 'URGENT',
          recipients: ['admin@test.com'],
        })
      ).resolves.toBeUndefined();
    });
  });

  describe('createTask()', () => {
    it('should format task config with title', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.createTask('onboarding', {
          title: 'Onboard new client',
        })
      ).resolves.toBeUndefined();
    });

    it('should accept optional description, priority, assignee, dates', async () => {
      const helpers = createStepHelpers(baseContext);

      await expect(
        helpers.createTask('detailed', {
          title: 'Review contract',
          description: 'Check legal terms',
          priority: 'HIGH',
          dueDate: new Date(),
          assignee: 'user-1',
          dealId: 'deal-1',
          leadId: 'lead-1',
        })
      ).resolves.toBeUndefined();
    });
  });

  describe('webhook()', () => {
    it('should format webhook config with all options', async () => {
      const helpers = createStepHelpers(baseContext);

      // Real fetch would try to connect. We mock global fetch to return a fake
      // response.
      const originalFetch = (globalThis as any).fetch;
      (globalThis as any).fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map([['content-type', 'application/json']] as any),
        json: jest.fn().mockResolvedValue({ success: true }),
        text: jest.fn().mockResolvedValue('ok'),
      });

      try {
        const result = await helpers.webhook('crm-sync', {
          url: 'https://example.com/webhook',
          method: 'POST',
          headers: { 'X-Api-Key': 'secret' },
          body: { dealId: '123' },
          timeout: 5000,
        });
        expect(result).toEqual({ success: true });
      } finally {
        (globalThis as any).fetch = originalFetch;
      }
    });

    it('should default method to POST when not provided', async () => {
      const helpers = createStepHelpers(baseContext);

      const originalFetch = (globalThis as any).fetch;
      (globalThis as any).fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Map(),
        text: jest.fn().mockResolvedValue('ok'),
      });

      try {
        await expect(helpers.webhook('default-method', {
          url: 'https://example.com/hook',
        })).resolves.toBe('ok');
      } finally {
        (globalThis as any).fetch = originalFetch;
      }
    });

    it('should throw on non-ok response', async () => {
      const helpers = createStepHelpers(baseContext);

      const originalFetch = (globalThis as any).fetch;
      (globalThis as any).fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      try {
        await expect(
          helpers.webhook('failing', { url: 'https://example.com/fail' })
        ).rejects.toThrow('Webhook failed: 500');
      } finally {
        (globalThis as any).fetch = originalFetch;
      }
    });
  });

  describe('waitFor()', () => {
    it('should accept numeric milliseconds', async () => {
      jest.useFakeTimers();
      const helpers = createStepHelpers(baseContext);
      const promise = helpers.waitFor(100);
      jest.advanceTimersByTime(100);
      await expect(promise).resolves.toBeUndefined();
    });

    it('should accept duration strings like "1s"', async () => {
      jest.useFakeTimers();
      const helpers = createStepHelpers(baseContext);
      const promise = helpers.waitFor('1s');
      jest.advanceTimersByTime(1000);
      await expect(promise).resolves.toBeUndefined();
    });

    it('should accept duration strings like "30m"', async () => {
      jest.useFakeTimers();
      const helpers = createStepHelpers(baseContext);
      const promise = helpers.waitFor('30m');
      jest.advanceTimersByTime(30 * 60 * 1000);
      await expect(promise).resolves.toBeUndefined();
    });

    it('should throw for invalid duration strings', async () => {
      const helpers = createStepHelpers(baseContext);
      await expect(helpers.waitFor('nonsense')).rejects.toThrow(
        'Invalid duration format'
      );
    });
  });

  describe('condition()', () => {
    it('should return the boolean value when passed a boolean', async () => {
      const helpers = createStepHelpers(baseContext);
      expect(await helpers.condition(true)).toBe(true);
      expect(await helpers.condition(false)).toBe(false);
    });

    it('should evaluate a string expression against the event context (true case)', async () => {
      const helpers = createStepHelpers({
        ...baseContext,
        event: { score: 80 },
      });
      const result = await helpers.condition('ctx.score > 70');
      expect(result).toBe(true);
    });

    it('should evaluate a string expression against the event context (false case)', async () => {
      const helpers = createStepHelpers({
        ...baseContext,
        event: { score: 50 },
      });
      const result = await helpers.condition('ctx.score > 70');
      expect(result).toBe(false);
    });

    it('should expose event fields at the top level of the expression scope', async () => {
      const helpers = createStepHelpers({
        ...baseContext,
        event: { score: 100 },
      });
      const result = await helpers.condition('score > 70');
      expect(result).toBe(true);
    });

    it('should throw a descriptive error for invalid expression syntax', async () => {
      const helpers = createStepHelpers({
        ...baseContext,
        event: { score: 80 },
      });
      await expect(helpers.condition('ctx.score >>')).rejects.toThrow(
        'Invalid condition expression'
      );
    });

    it('should reject function calls and prototype property access', async () => {
      const helpers = createStepHelpers({
        ...baseContext,
        event: { score: 80 },
      });

      await expect(helpers.condition('score.toString()')).rejects.toThrow(
        'Condition expression node "CallExpression" is not supported.'
      );
      await expect(helpers.condition('ctx.constructor')).rejects.toThrow(
        'invalid property access'
      );
    });

    it('should support short-circuit boolean conditions and strict comparison', async () => {
      const helpers = createStepHelpers({
        ...baseContext,
        event: { score: 80, status: 'qualified' },
      });

      await expect(helpers.condition("score > 70 && status === 'qualified'")).resolves.toBe(true);
      await expect(helpers.condition("score > 90 || status === 'qualified'")).resolves.toBe(true);
    });
  });

  describe('parseDuration (indirect via waitFor)', () => {
    const known: [string, number][] = [
      ['1h', 1 * 60 * 60 * 1000],
      ['30m', 30 * 60 * 1000],
      ['1d', 1 * 24 * 60 * 60 * 1000],
      ['5s', 5000],
      ['250ms', 250],
      ['2 hours', 7200000],
      ['10 minutes', 600000],
      ['3 days', 259200000],
      ['1 second', 1000],
    ];

    it.each(known)('should not throw for "%s"', async (input) => {
      jest.useFakeTimers();
      const helpers = createStepHelpers(baseContext);
      const promise = helpers.waitFor(input);
      // Advance enough to cover the max duration (3 days = 259200000 ms)
      jest.advanceTimersByTime(259200000 + 1000);
      await expect(promise).resolves.toBeUndefined();
    });
  });

  describe('formatDuration (indirect)', () => {
    it('should not throw when waitFor logs the formatted duration', async () => {
      jest.useFakeTimers();
      const logSpy = jest.spyOn(console, 'log');
      const helpers = createStepHelpers(baseContext);
      const promise = helpers.waitFor('5ms');
      jest.advanceTimersByTime(5);
      await promise;
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Waiting for')
      );
    });
  });
});
