import { LLMError, LLMErrorCode } from './llm.error';
import { ToolExecutionError, ToolExecutionErrorCode } from './tool-execution.error';
import { AgentConfigurationError, AgentConfigurationErrorCode } from './agent-configuration.error';
import { RateLimitError } from './rate-limit.error';
import { PromptInjectionError } from './prompt-injection.error';
import { BaseError } from './base.error';

/**
 * Error Mapper
 *
 * Centralizes the mapping of technical errors to user-friendly messages.
 * Ensures consistent, Portuguese error messages across the application.
 *
 * Usage:
 * ```typescript
 * try {
 *   await llmService.chat(...);
 * } catch (error) {
 *   const userFriendlyError = ErrorMapper.fromError(error);
 *   return { error: userFriendlyError.getUserMessage() };
 * }
 * ```
 */
export class ErrorMapper {
  /**
   * Convert any error to a BaseError with user-friendly message.
   * If the error is already a BaseError, returns it unchanged.
   * Otherwise, wraps it in a generic error.
   */
  static fromError(error: unknown): BaseError {
    // Already a BaseError - return as-is
    if (error instanceof BaseError) {
      return error;
    }

    // Convert Error to BaseError
    if (error instanceof Error) {
      return this.fromGenericError(error);
    }

    // Handle non-Error objects
    const message = typeof error === 'string' ? error : 'Unknown error occurred';
    return this.fromGenericError(new Error(message));
  }

  /**
   * Map generic Error to appropriate BaseError subclass based on message content.
   */
  private static fromGenericError(error: Error): BaseError {
    const message = error.message.toLowerCase();

    // Check for rate limit errors
    if (
      message.includes('rate limit') ||
      message.includes('too many requests') ||
      message.includes('429')
    ) {
      return new RateLimitError(error.message, 100);
    }

    // Check for LLM provider errors
    if (
      message.includes('openai') ||
      message.includes('anthropic') ||
      message.includes('api key') ||
      message.includes('model not found')
    ) {
      return LLMError.fromProviderError(error, 'unknown');
    }

    // Check for tool execution errors
    if (
      message.includes('tool') ||
      message.includes('execution') ||
      message.includes('timeout')
    ) {
      return new ToolExecutionError(
        error.message,
        ToolExecutionErrorCode.EXECUTION_FAILED,
      );
    }

    // Check for configuration errors
    if (message.includes('config') || message.includes('invalid')) {
      return new AgentConfigurationError(
        error.message,
        AgentConfigurationErrorCode.INVALID_CONFIGURATION,
      );
    }

    // Default: generic execution failed error
    return new ToolExecutionError(error.message, ToolExecutionErrorCode.EXECUTION_FAILED);
  }

  /**
   * Get user-friendly message for common error scenarios.
   * This is a convenience method for common patterns.
   */
  static getUserMessage(errorCodeOrType: string): string {
    const messages: Record<string, string> = {
      // LLM Errors
      [LLMErrorCode.RATE_LIMIT]: 'Estamos com alta demanda. Tente novamente em 1 minuto.',
      [LLMErrorCode.INVALID_API_KEY]:
        'Erro de configuração do sistema. Nossa equipe foi notificada.',
      [LLMErrorCode.CONTEXT_LENGTH_EXCEEDED]:
        'A conversa ficou muito longa. Vamos começar uma nova?',
      [LLMErrorCode.TIMEOUT]: 'A solicitação demorou muito. Por favor, tente novamente.',
      [LLMErrorCode.PROVIDER_ERROR]:
        'Serviço temporariamente indisponível. Tente novamente em alguns minutos.',

      // Tool Execution Errors
      [ToolExecutionErrorCode.EXECUTION_FAILED]:
        'Não consegui executar essa ação agora. Você pode reformular?',
      [ToolExecutionErrorCode.TIMEOUT]:
        'A ação demorou muito para ser executada. Tente novamente.',
      [ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN]:
        'Este serviço está temporariamente indisponível. Tente novamente em alguns minutos.',
      [ToolExecutionErrorCode.RATE_LIMIT]: 'Muitas solicitações. Aguarde um momento e tente novamente.',
      [ToolExecutionErrorCode.UNAUTHORIZED]:
        'Você não tem permissão para executar esta ação.',
      [ToolExecutionErrorCode.INVALID_PARAMETERS]:
        'Os dados fornecidos são inválidos. Por favor, verifique e tente novamente.',

      // Agent Configuration Errors
      [AgentConfigurationErrorCode.INVALID_CONFIGURATION]:
        'Erro de configuração do agente. Contate o suporte.',
      [AgentConfigurationErrorCode.MISSING_CONFIGURATION]:
        'Configuração incompleta. Contate o suporte.',
      [AgentConfigurationErrorCode.INVALID_MODEL]:
        'Modelo de IA não configurado corretamente. Contate o suporte.',

      // Generic
      generic: 'Ocorreu um erro inesperado. Por favor, tente novamente.',
      network: 'Erro de conexão. Verifique sua internet e tente novamente.',
      server: 'Erro no servidor. Nossa equipe foi notificada.',
    };

    return messages[errorCodeOrType] || messages.generic;
  }

  /**
   * Create user-friendly error for API responses.
   * Returns an object ready to be sent as JSON response.
   */
  static toApiResponse(error: unknown): {
    success: false;
    error: {
      code: string;
      message: string;
      statusCode: number;
      metadata?: Record<string, any>;
    };
  } {
    const baseError = this.fromError(error);

    return {
      success: false,
      error: {
        code: baseError.code,
        message: baseError.getUserMessage(),
        statusCode: baseError.statusCode,
        ...(baseError.metadata && Object.keys(baseError.metadata).length > 0
          ? { metadata: baseError.metadata }
          : {}),
      },
    };
  }

  /**
   * Check if an error should be reported to Sentry.
   */
  static shouldReportToSentry(error: unknown): boolean {
    if (error instanceof BaseError) {
      return error.reportToSentry;
    }

    // Unknown errors should be reported
    return true;
  }

  /**
   * Extract error code from any error.
   */
  static getErrorCode(error: unknown): string {
    if (error instanceof BaseError) {
      return error.code;
    }

    if (error instanceof Error) {
      return 'UNKNOWN_ERROR';
    }

    return 'INTERNAL_ERROR';
  }

  /**
   * Extract HTTP status code from any error.
   */
  static getStatusCode(error: unknown): number {
    if (error instanceof BaseError) {
      return error.statusCode;
    }

    // Default to 500 for unknown errors
    return 500;
  }
}
