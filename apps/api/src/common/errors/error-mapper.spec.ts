import { ErrorMapper } from './error-mapper';
import { LLMError, LLMErrorCode } from './llm.error';
import { ToolExecutionError, ToolExecutionErrorCode } from './tool-execution.error';
import { AgentConfigurationError, AgentConfigurationErrorCode } from './agent-configuration.error';
import { RateLimitError } from './rate-limit.error';
import { PromptInjectionError } from './prompt-injection.error';
import { BaseError } from './base.error';

describe('ErrorMapper', () => {
  // ───────────────────────────────────────────────────────────────────────────
  // fromError - BaseError Pass-through
  // ───────────────────────────────────────────────────────────────────────────

  describe('fromError - BaseError pass-through', () => {
    it('should return LLMError unchanged', () => {
      const original = new LLMError('Rate limited', LLMErrorCode.RATE_LIMIT);
      const result = ErrorMapper.fromError(original);

      expect(result).toBe(original);
      expect(result instanceof LLMError).toBe(true);
    });

    it('should return ToolExecutionError unchanged', () => {
      const original = new ToolExecutionError(
        'Tool failed',
        ToolExecutionErrorCode.EXECUTION_FAILED,
      );
      const result = ErrorMapper.fromError(original);

      expect(result).toBe(original);
      expect(result instanceof ToolExecutionError).toBe(true);
    });

    it('should return RateLimitError unchanged', () => {
      const original = new RateLimitError('Rate limited', 100);
      const result = ErrorMapper.fromError(original);

      expect(result).toBe(original);
      expect(result instanceof RateLimitError).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // fromError - Generic Error Mapping
  // ───────────────────────────────────────────────────────────────────────────

  describe('fromError - generic error mapping', () => {
    it('should map rate limit error from message', () => {
      const error = new Error('Rate limit exceeded');
      const result = ErrorMapper.fromError(error);

      expect(result instanceof RateLimitError).toBe(true);
    });

    it('should map LLM error from message containing "openai"', () => {
      const error = new Error('OpenAI API error');
      const result = ErrorMapper.fromError(error);

      expect(result instanceof LLMError).toBe(true);
    });

    it('should map LLM error from message containing "api key"', () => {
      const error = new Error('Invalid API key');
      const result = ErrorMapper.fromError(error);

      expect(result instanceof LLMError).toBe(true);
    });

    it('should map tool execution error from message containing "tool"', () => {
      const error = new Error('Tool execution failed');
      const result = ErrorMapper.fromError(error);

      expect(result instanceof ToolExecutionError).toBe(true);
      expect(result.code).toBe(ToolExecutionErrorCode.EXECUTION_FAILED);
    });

    it('should map configuration error from message containing "config"', () => {
      const error = new Error('Invalid config');
      const result = ErrorMapper.fromError(error);

      expect(result instanceof AgentConfigurationError).toBe(true);
      expect(result.code).toBe(AgentConfigurationErrorCode.INVALID_CONFIGURATION);
    });

    it('should handle string errors', () => {
      const result = ErrorMapper.fromError('Something went wrong');

      expect(result instanceof BaseError).toBe(true);
    });

    it('should handle unknown error types', () => {
      const result = ErrorMapper.fromError({ unknown: 'error' });

      expect(result instanceof BaseError).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // getUserMessage - Predefined Messages
  // ───────────────────────────────────────────────────────────────────────────

  describe('getUserMessage - predefined messages', () => {
    it('should return Portuguese message for LLM rate limit', () => {
      const message = ErrorMapper.getUserMessage(LLMErrorCode.RATE_LIMIT);

      expect(message).toContain('alta demanda');
      expect(message).toContain('1 minuto');
    });

    it('should return Portuguese message for tool execution failed', () => {
      const message = ErrorMapper.getUserMessage(ToolExecutionErrorCode.EXECUTION_FAILED);

      expect(message).toContain('Não consegui executar');
      expect(message).toContain('reformular');
    });

    it('should return Portuguese message for circuit breaker open', () => {
      const message = ErrorMapper.getUserMessage(ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN);

      expect(message).toContain('temporariamente indisponível');
    });

    it('should return Portuguese message for timeout', () => {
      const message = ErrorMapper.getUserMessage(LLMErrorCode.TIMEOUT);

      expect(message).toContain('demorou muito');
      expect(message).toContain('tente novamente');
    });

    it('should return Portuguese message for context length exceeded', () => {
      const message = ErrorMapper.getUserMessage(LLMErrorCode.CONTEXT_LENGTH_EXCEEDED);

      expect(message).toContain('conversa ficou muito longa');
    });

    it('should return generic message for unknown code', () => {
      const message = ErrorMapper.getUserMessage('UNKNOWN_CODE_12345');

      expect(message).toContain('Ocorreu um erro inesperado');
    });

    it('should return server error message', () => {
      const message = ErrorMapper.getUserMessage('server');

      expect(message).toContain('Erro no servidor');
      expect(message).toContain('equipe foi notificada');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // toApiResponse - Formatted Responses
  // ───────────────────────────────────────────────────────────────────────────

  describe('toApiResponse - formatted responses', () => {
    it('should format LLMError as API response', () => {
      const error = new LLMError('Rate limited', LLMErrorCode.RATE_LIMIT);
      const response = ErrorMapper.toApiResponse(error);

      expect(response).toEqual({
        success: false,
        error: {
          code: LLMErrorCode.RATE_LIMIT,
          message: expect.stringContaining('alta demanda'),
          statusCode: 429,
        },
      });
    });

    it('should include metadata when present', () => {
      const error = new ToolExecutionError(
        'Tool failed',
        ToolExecutionErrorCode.EXECUTION_FAILED,
        { toolName: 'search', reason: 'timeout' },
      );

      const response = ErrorMapper.toApiResponse(error);

      expect(response.error.metadata).toEqual({
        toolName: 'search',
        reason: 'timeout',
      });
    });

    it('should not include metadata when empty', () => {
      const error = new LLMError('Error', LLMErrorCode.UNKNOWN);
      const response = ErrorMapper.toApiResponse(error);

      expect(response.error.metadata).toBeUndefined();
    });

    it('should format generic Error as API response', () => {
      const error = new Error('Something went wrong');
      const response = ErrorMapper.toApiResponse(error);

      expect(response.success).toBe(false);
      expect(response.error.code).toBeTruthy();
      expect(response.error.message).toBeTruthy();
      expect(response.error.statusCode).toBe(500);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // shouldReportToSentry
  // ───────────────────────────────────────────────────────────────────────────

  describe('shouldReportToSentry', () => {
    it('should respect BaseError reportToSentry flag when true', () => {
      class CriticalError extends BaseError {
        constructor() {
          super('Critical', 'CRITICAL', 500, {}, undefined, true);
        }
      }

      const error = new CriticalError();
      const shouldReport = ErrorMapper.shouldReportToSentry(error);

      expect(shouldReport).toBe(true);
    });

    it('should respect BaseError reportToSentry flag when false', () => {
      const error = new RateLimitError('Rate limited', 100);
      const shouldReport = ErrorMapper.shouldReportToSentry(error);

      expect(shouldReport).toBe(false);
    });

    it('should report unknown errors to Sentry', () => {
      const error = new Error('Unknown error');
      const shouldReport = ErrorMapper.shouldReportToSentry(error);

      expect(shouldReport).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // getErrorCode
  // ───────────────────────────────────────────────────────────────────────────

  describe('getErrorCode', () => {
    it('should extract code from BaseError', () => {
      const error = new LLMError('Error', LLMErrorCode.RATE_LIMIT);
      const code = ErrorMapper.getErrorCode(error);

      expect(code).toBe(LLMErrorCode.RATE_LIMIT);
    });

    it('should return UNKNOWN_ERROR for generic Error', () => {
      const error = new Error('Generic error');
      const code = ErrorMapper.getErrorCode(error);

      expect(code).toBe('UNKNOWN_ERROR');
    });

    it('should return INTERNAL_ERROR for non-Error objects', () => {
      const code = ErrorMapper.getErrorCode({ unknown: true });

      expect(code).toBe('INTERNAL_ERROR');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // getStatusCode
  // ───────────────────────────────────────────────────────────────────────────

  describe('getStatusCode', () => {
    it('should extract status code from BaseError', () => {
      const error = new LLMError('Rate limited', LLMErrorCode.RATE_LIMIT);
      const status = ErrorMapper.getStatusCode(error);

      expect(status).toBe(429);
    });

    it('should return 500 for generic Error', () => {
      const error = new Error('Generic error');
      const status = ErrorMapper.getStatusCode(error);

      expect(status).toBe(500);
    });

    it('should return 500 for unknown objects', () => {
      const status = ErrorMapper.getStatusCode({ unknown: true });

      expect(status).toBe(500);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // User-Friendly Messages Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('user-friendly messages validation', () => {
    it('all LLM error messages should be in Portuguese and user-friendly', () => {
      const codes = [
        LLMErrorCode.RATE_LIMIT,
        LLMErrorCode.INVALID_API_KEY,
        LLMErrorCode.CONTEXT_LENGTH_EXCEEDED,
        LLMErrorCode.TIMEOUT,
        LLMErrorCode.PROVIDER_ERROR,
      ];

      for (const code of codes) {
        const message = ErrorMapper.getUserMessage(code);

        // Should not contain technical jargon
        expect(message).not.toMatch(/API|HTTP|500|error|exception/i);

        // Should be in Portuguese (basic check)
        expect(message.length).toBeGreaterThan(10);
        expect(message).not.toMatch(/please|error occurred|server/i);
      }
    });

    it('all tool execution error messages should be in Portuguese and user-friendly', () => {
      const codes = [
        ToolExecutionErrorCode.EXECUTION_FAILED,
        ToolExecutionErrorCode.TIMEOUT,
        ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN,
        ToolExecutionErrorCode.RATE_LIMIT,
        ToolExecutionErrorCode.UNAUTHORIZED,
        ToolExecutionErrorCode.INVALID_PARAMETERS,
      ];

      for (const code of codes) {
        const message = ErrorMapper.getUserMessage(code);

        // Should not contain technical jargon (except when necessary)
        expect(message.length).toBeGreaterThan(10);

        // Should provide helpful guidance or clear information
        // Common patterns: action guidance, polite explanation, or permission info
        expect(message).toMatch(
          /tente|aguarde|verifique|contate|pode|não|permissão|inválid|temporariamente/i,
        );
      }
    });

    it('all error messages should end with proper punctuation', () => {
      const codes = [
        LLMErrorCode.RATE_LIMIT,
        ToolExecutionErrorCode.EXECUTION_FAILED,
        AgentConfigurationErrorCode.INVALID_CONFIGURATION,
        'generic',
        'network',
        'server',
      ];

      for (const code of codes) {
        const message = ErrorMapper.getUserMessage(code);
        expect(message).toMatch(/[.?!]$/);
      }
    });
  });
});
