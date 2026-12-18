import { BaseError } from './base.error';

/**
 * LLM Error Codes
 */
export enum LLMErrorCode {
  RATE_LIMIT = 'LLM_RATE_LIMIT',
  INVALID_API_KEY = 'LLM_INVALID_API_KEY',
  INVALID_REQUEST = 'LLM_INVALID_REQUEST',
  MODEL_NOT_FOUND = 'LLM_MODEL_NOT_FOUND',
  CONTEXT_LENGTH_EXCEEDED = 'LLM_CONTEXT_LENGTH_EXCEEDED',
  CONTENT_FILTER = 'LLM_CONTENT_FILTER',
  TIMEOUT = 'LLM_TIMEOUT',
  PROVIDER_ERROR = 'LLM_PROVIDER_ERROR',
  UNKNOWN = 'LLM_UNKNOWN_ERROR',
}

/**
 * LLM Error
 *
 * Errors related to LLM provider operations (OpenAI, Anthropic, etc.)
 */
export class LLMError extends BaseError {
  public readonly provider?: string;
  public readonly model?: string;

  constructor(
    message: string,
    code: LLMErrorCode = LLMErrorCode.UNKNOWN,
    metadata: Record<string, any> = {},
    userMessage?: string,
  ) {
    // Determine status code based on error type
    const statusCode = LLMError.getStatusCode(code);

    // Extract provider and model from metadata if available
    const provider = metadata.provider;
    const model = metadata.model;

    super(
      message,
      code,
      statusCode,
      metadata,
      userMessage || LLMError.getDefaultUserMessage(code),
      LLMError.shouldReportToSentry(code),
    );

    this.provider = provider;
    this.model = model;
  }

  /**
   * Map LLM error codes to HTTP status codes
   */
  private static getStatusCode(code: LLMErrorCode): number {
    switch (code) {
      case LLMErrorCode.RATE_LIMIT:
        return 429;
      case LLMErrorCode.INVALID_API_KEY:
        return 401;
      case LLMErrorCode.INVALID_REQUEST:
      case LLMErrorCode.CONTEXT_LENGTH_EXCEEDED:
      case LLMErrorCode.CONTENT_FILTER:
        return 400;
      case LLMErrorCode.MODEL_NOT_FOUND:
        return 404;
      case LLMErrorCode.TIMEOUT:
        return 504;
      default:
        return 500;
    }
  }

  /**
   * Get default user-friendly message for error code
   */
  private static getDefaultUserMessage(code: LLMErrorCode): string {
    switch (code) {
      case LLMErrorCode.RATE_LIMIT:
        return 'Estamos com alta demanda. Por favor, tente novamente em 1 minuto.';
      case LLMErrorCode.INVALID_API_KEY:
        return 'Configuração de IA inválida. Entre em contato com o suporte.';
      case LLMErrorCode.CONTEXT_LENGTH_EXCEEDED:
        return 'A conversa está muito longa. Por favor, inicie uma nova conversa.';
      case LLMErrorCode.CONTENT_FILTER:
        return 'Sua mensagem contém conteúdo inadequado. Por favor, reformule.';
      case LLMErrorCode.TIMEOUT:
        return 'O serviço de IA está demorando para responder. Tente novamente.';
      case LLMErrorCode.MODEL_NOT_FOUND:
        return 'Modelo de IA não encontrado. Verifique a configuração.';
      default:
        return 'Erro ao processar sua mensagem. Tente novamente em alguns instantes.';
    }
  }

  /**
   * Determine if error should be reported to Sentry
   * Only report critical/unexpected errors
   */
  private static shouldReportToSentry(code: LLMErrorCode): boolean {
    // Don't report rate limits or user errors
    const nonCriticalCodes = [
      LLMErrorCode.RATE_LIMIT,
      LLMErrorCode.INVALID_REQUEST,
      LLMErrorCode.CONTENT_FILTER,
      LLMErrorCode.CONTEXT_LENGTH_EXCEEDED,
    ];

    return !nonCriticalCodes.includes(code);
  }

  /**
   * Create LLMError from provider error
   */
  static fromProviderError(
    error: any,
    provider: string,
    model?: string,
  ): LLMError {
    const status = error.status || error.statusCode;
    const message = error.message || 'Unknown LLM error';

    let code = LLMErrorCode.UNKNOWN;
    const metadata: Record<string, any> = { provider, model, originalError: message };

    // Map provider error codes to our error codes
    if (status === 429) {
      code = LLMErrorCode.RATE_LIMIT;
    } else if (status === 401 || status === 403) {
      code = LLMErrorCode.INVALID_API_KEY;
    } else if (status === 400) {
      if (message.includes('context') || message.includes('token')) {
        code = LLMErrorCode.CONTEXT_LENGTH_EXCEEDED;
      } else if (message.includes('content') || message.includes('policy')) {
        code = LLMErrorCode.CONTENT_FILTER;
      } else {
        code = LLMErrorCode.INVALID_REQUEST;
      }
    } else if (status === 404) {
      code = LLMErrorCode.MODEL_NOT_FOUND;
    } else if (message.includes('timeout') || message.includes('timed out')) {
      code = LLMErrorCode.TIMEOUT;
    } else if (status >= 500) {
      code = LLMErrorCode.PROVIDER_ERROR;
      metadata.statusCode = status;
    }

    return new LLMError(message, code, metadata);
  }
}
