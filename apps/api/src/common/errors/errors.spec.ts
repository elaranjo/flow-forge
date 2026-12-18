import { BaseError } from './base.error';
import { LLMError, LLMErrorCode } from './llm.error';
import { ToolExecutionError, ToolExecutionErrorCode } from './tool-execution.error';
import { AgentConfigurationError, AgentConfigurationErrorCode } from './agent-configuration.error';
import { RateLimitError } from './rate-limit.error';
import { PromptInjectionError, PromptInjectionErrorCode } from './prompt-injection.error';

describe('Custom Error Classes', () => {
  // ───────────────────────────────────────────────────────────────────────────
  // BaseError
  // ───────────────────────────────────────────────────────────────────────────

  describe('BaseError', () => {
    class TestError extends BaseError {
      constructor(message: string) {
        super(message, 'TEST_ERROR', 400, { foo: 'bar' }, 'User message', false);
      }
    }

    it('should create error with all properties', () => {
      const error = new TestError('Technical message');

      expect(error.message).toBe('Technical message');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.statusCode).toBe(400);
      expect(error.metadata).toEqual({ foo: 'bar' });
      expect(error.userMessage).toBe('User message');
      expect(error.reportToSentry).toBe(false);
      expect(error.name).toBe('TestError');
    });

    it('should serialize to JSON', () => {
      const error = new TestError('Test');
      const json = error.toJSON();

      expect(json).toMatchObject({
        name: 'TestError',
        code: 'TEST_ERROR',
        message: 'Test',
        userMessage: 'User message',
        statusCode: 400,
        metadata: { foo: 'bar' },
      });
      expect(json.stack).toBeDefined();
    });

    it('should return user message or fallback to technical', () => {
      const withUser = new TestError('Technical');
      expect(withUser.getUserMessage()).toBe('User message');

      class NoUserMessageError extends BaseError {
        constructor() {
          super('Technical only', 'TEST', 500);
        }
      }
      const withoutUser = new NoUserMessageError();
      expect(withoutUser.getUserMessage()).toBe('Technical only');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // LLMError
  // ───────────────────────────────────────────────────────────────────────────

  describe('LLMError', () => {
    it('should create rate limit error with correct status code', () => {
      const error = new LLMError('Rate limited', LLMErrorCode.RATE_LIMIT);

      expect(error.code).toBe(LLMErrorCode.RATE_LIMIT);
      expect(error.statusCode).toBe(429);
      expect(error.userMessage).toContain('alta demanda');
      expect(error.reportToSentry).toBe(false);
    });

    it('should create invalid API key error', () => {
      const error = new LLMError('Invalid key', LLMErrorCode.INVALID_API_KEY, {
        provider: 'OpenAI',
        model: 'gpt-4',
      });

      expect(error.statusCode).toBe(401);
      expect(error.provider).toBe('OpenAI');
      expect(error.model).toBe('gpt-4');
      expect(error.reportToSentry).toBe(true);
    });

    it('should create context length exceeded error', () => {
      const error = new LLMError('Too long', LLMErrorCode.CONTEXT_LENGTH_EXCEEDED);

      expect(error.statusCode).toBe(400);
      expect(error.userMessage).toContain('conversa está muito longa');
      expect(error.reportToSentry).toBe(false);
    });

    it('should create provider error and report to Sentry', () => {
      const error = new LLMError('Provider down', LLMErrorCode.PROVIDER_ERROR);

      expect(error.statusCode).toBe(500);
      expect(error.reportToSentry).toBe(true);
    });

    it('should create error from provider error object', () => {
      const providerError = {
        status: 429,
        message: 'Rate limit exceeded',
      };

      const error = LLMError.fromProviderError(providerError, 'OpenAI', 'gpt-4');

      expect(error.code).toBe(LLMErrorCode.RATE_LIMIT);
      expect(error.statusCode).toBe(429);
      expect(error.provider).toBe('OpenAI');
      expect(error.model).toBe('gpt-4');
      expect(error.metadata.originalError).toBe('Rate limit exceeded');
    });

    it('should detect context length from error message', () => {
      const providerError = {
        status: 400,
        message: 'Maximum context length exceeded',
      };

      const error = LLMError.fromProviderError(providerError, 'Anthropic');

      expect(error.code).toBe(LLMErrorCode.CONTEXT_LENGTH_EXCEEDED);
    });

    it('should detect content filter from error message', () => {
      const providerError = {
        status: 400,
        message: 'Content policy violation',
      };

      const error = LLMError.fromProviderError(providerError, 'OpenAI');

      expect(error.code).toBe(LLMErrorCode.CONTENT_FILTER);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // ToolExecutionError
  // ───────────────────────────────────────────────────────────────────────────

  describe('ToolExecutionError', () => {
    it('should create timeout error with tool context', () => {
      const error = new ToolExecutionError(
        'Tool timed out',
        ToolExecutionErrorCode.TIMEOUT,
        { toolType: 'API', toolName: 'fetch_data' },
      );

      expect(error.code).toBe(ToolExecutionErrorCode.TIMEOUT);
      expect(error.statusCode).toBe(503);
      expect(error.toolType).toBe('API');
      expect(error.toolName).toBe('fetch_data');
      expect(error.userMessage).toContain('de API');
      expect(error.reportToSentry).toBe(true);
    });

    it('should create circuit breaker error without Sentry report', () => {
      const error = new ToolExecutionError(
        'Circuit open',
        ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN,
        { toolType: 'DATABASE' },
      );

      expect(error.statusCode).toBe(503);
      expect(error.userMessage).toContain('temporariamente indisponível');
      expect(error.reportToSentry).toBe(false);
    });

    it('should create invalid parameters error', () => {
      const error = new ToolExecutionError(
        'Invalid params',
        ToolExecutionErrorCode.INVALID_PARAMETERS,
      );

      expect(error.statusCode).toBe(400);
      expect(error.userMessage).toContain('parâmetros fornecidos são inválidos');
      expect(error.reportToSentry).toBe(false);
    });

    it('should handle different tool types', () => {
      const emailError = new ToolExecutionError(
        'Failed',
        ToolExecutionErrorCode.EXECUTION_FAILED,
        { toolType: 'EMAIL' },
      );
      expect(emailError.userMessage).toContain('de envio de email');

      const webhookError = new ToolExecutionError(
        'Failed',
        ToolExecutionErrorCode.EXECUTION_FAILED,
        { toolType: 'WEBHOOK' },
      );
      expect(webhookError.userMessage).toContain('de webhook');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // AgentConfigurationError
  // ───────────────────────────────────────────────────────────────────────────

  describe('AgentConfigurationError', () => {
    it('should create missing configuration error', () => {
      const error = new AgentConfigurationError(
        'Missing config',
        AgentConfigurationErrorCode.MISSING_CONFIGURATION,
        { agentId: 'agent-123', configField: 'apiKey' },
      );

      expect(error.code).toBe(AgentConfigurationErrorCode.MISSING_CONFIGURATION);
      expect(error.statusCode).toBe(400);
      expect(error.agentId).toBe('agent-123');
      expect(error.configField).toBe('apiKey');
      expect(error.userMessage).toContain('não está configurado');
      expect(error.reportToSentry).toBe(true);
    });

    it('should create disabled agent error', () => {
      const error = new AgentConfigurationError(
        'Agent disabled',
        AgentConfigurationErrorCode.DISABLED,
      );

      expect(error.userMessage).toContain('desativado');
      expect(error.reportToSentry).toBe(true);
    });

    it('should always report configuration errors', () => {
      const errors = [
        AgentConfigurationErrorCode.MISSING_CONFIGURATION,
        AgentConfigurationErrorCode.INVALID_MODEL,
        AgentConfigurationErrorCode.MISSING_CREDENTIALS,
      ];

      errors.forEach((code) => {
        const error = new AgentConfigurationError('Error', code);
        expect(error.reportToSentry).toBe(true);
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // RateLimitError
  // ───────────────────────────────────────────────────────────────────────────

  describe('RateLimitError', () => {
    it('should create rate limit error with reset time', () => {
      const resetAt = new Date(Date.now() + 60000); // 1 minute from now
      const error = new RateLimitError('Rate limited', 100, {}, resetAt);

      expect(error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(error.statusCode).toBe(429);
      expect(error.limit).toBe(100);
      expect(error.resetAt).toEqual(resetAt);
      expect(error.userMessage).toContain('100 requisições');
      expect(error.reportToSentry).toBe(false);
    });

    it('should include resource name in message', () => {
      const error = new RateLimitError('Rate limited', 50, { resource: 'API calls' });

      expect(error.userMessage).toContain('para API calls');
      expect(error.resource).toBe('API calls');
    });

    it('should format reset time correctly', () => {
      const resetIn1Min = new Date(Date.now() + 60000);
      const error1 = new RateLimitError('Rate limited', 10, {}, resetIn1Min);
      expect(error1.userMessage).toContain('1 minuto');

      const resetIn5Mins = new Date(Date.now() + 300000);
      const error5 = new RateLimitError('Rate limited', 10, {}, resetIn5Mins);
      expect(error5.userMessage).toContain('5 minutos');

      const resetIn2Hours = new Date(Date.now() + 7200000);
      const error2h = new RateLimitError('Rate limited', 10, {}, resetIn2Hours);
      expect(error2h.userMessage).toContain('2 horas');
    });

    it('should calculate remaining time', () => {
      const resetAt = new Date(Date.now() + 30000); // 30 seconds
      const error = new RateLimitError('Rate limited', 100, {}, resetAt);

      const remaining = error.getRemainingTimeSeconds();
      expect(remaining).toBeGreaterThan(0);
      expect(remaining).toBeLessThanOrEqual(30);
    });

    it('should return null when no reset time', () => {
      const error = new RateLimitError('Rate limited', 100);

      expect(error.getRemainingTimeSeconds()).toBeNull();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // PromptInjectionError
  // ───────────────────────────────────────────────────────────────────────────

  describe('PromptInjectionError', () => {
    it('should create prompt injection error', () => {
      const error = new PromptInjectionError(
        'Injection detected',
        PromptInjectionErrorCode.DETECTED,
        { detectedPattern: 'ignore previous instructions' },
        'high',
      );

      expect(error.code).toBe(PromptInjectionErrorCode.DETECTED);
      expect(error.statusCode).toBe(400);
      expect(error.detectedPattern).toBe('ignore previous instructions');
      expect(error.severity).toBe('high');
      expect(error.reportToSentry).toBe(true);
    });

    it('should redact user input from metadata', () => {
      const error = new PromptInjectionError(
        'Injection',
        PromptInjectionErrorCode.DETECTED,
        { userInput: 'sensitive content', detectedPattern: 'test' },
      );

      expect(error.metadata.userInput).toBe('[REDACTED]');
      expect(error.metadata.detectedPattern).toBe('test');
    });

    it('should create from detected pattern', () => {
      const jailbreakError = PromptInjectionError.fromPattern('ignore instructions', 'high');
      expect(jailbreakError.code).toBe(PromptInjectionErrorCode.JAILBREAK_ATTEMPT);
      expect(jailbreakError.severity).toBe('high');

      const systemError = PromptInjectionError.fromPattern('print system prompt', 'medium');
      expect(systemError.code).toBe(PromptInjectionErrorCode.SYSTEM_PROMPT_LEAK);

      const suspiciousError = PromptInjectionError.fromPattern('unexpected pattern');
      expect(suspiciousError.code).toBe(PromptInjectionErrorCode.SUSPICIOUS_PATTERN);
    });

    it('should have user-friendly messages', () => {
      const error1 = new PromptInjectionError(
        'Jailbreak',
        PromptInjectionErrorCode.JAILBREAK_ATTEMPT,
      );
      expect(error1.userMessage).toContain('padrões não permitidos');

      const error2 = new PromptInjectionError(
        'System leak',
        PromptInjectionErrorCode.SYSTEM_PROMPT_LEAK,
      );
      expect(error2.userMessage).toContain('não pode ser processada');
    });

    it('should always report security errors', () => {
      const error = new PromptInjectionError('Test', PromptInjectionErrorCode.DETECTED);
      expect(error.reportToSentry).toBe(true);
    });
  });
});
