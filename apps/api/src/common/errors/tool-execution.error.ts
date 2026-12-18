import { BaseError } from './base.error';

/**
 * Tool Execution Error Codes
 */
export enum ToolExecutionErrorCode {
  EXECUTION_FAILED = 'TOOL_EXECUTION_FAILED',
  TIMEOUT = 'TOOL_TIMEOUT',
  INVALID_PARAMETERS = 'TOOL_INVALID_PARAMETERS',
  UNAUTHORIZED = 'TOOL_UNAUTHORIZED',
  NOT_FOUND = 'TOOL_NOT_FOUND',
  CIRCUIT_BREAKER_OPEN = 'TOOL_CIRCUIT_BREAKER_OPEN',
  RATE_LIMIT = 'TOOL_RATE_LIMIT',
  EXTERNAL_SERVICE_ERROR = 'TOOL_EXTERNAL_SERVICE_ERROR',
}

/**
 * Tool Execution Error
 *
 * Errors related to agent tool execution (API calls, database queries, webhooks, etc.)
 */
export class ToolExecutionError extends BaseError {
  public readonly toolType?: string;
  public readonly toolName?: string;

  constructor(
    message: string,
    code: ToolExecutionErrorCode = ToolExecutionErrorCode.EXECUTION_FAILED,
    metadata: Record<string, any> = {},
    userMessage?: string,
  ) {
    const statusCode = ToolExecutionError.getStatusCode(code);

    const toolType = metadata.toolType;
    const toolName = metadata.toolName;

    super(
      message,
      code,
      statusCode,
      metadata,
      userMessage || ToolExecutionError.getDefaultUserMessage(code, toolType),
      ToolExecutionError.shouldReportToSentry(code),
    );

    this.toolType = toolType;
    this.toolName = toolName;
  }

  /**
   * Map tool error codes to HTTP status codes
   */
  private static getStatusCode(code: ToolExecutionErrorCode): number {
    switch (code) {
      case ToolExecutionErrorCode.INVALID_PARAMETERS:
        return 400;
      case ToolExecutionErrorCode.UNAUTHORIZED:
        return 401;
      case ToolExecutionErrorCode.NOT_FOUND:
        return 404;
      case ToolExecutionErrorCode.RATE_LIMIT:
        return 429;
      case ToolExecutionErrorCode.TIMEOUT:
      case ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN:
        return 503;
      default:
        return 500;
    }
  }

  /**
   * Get default user-friendly message for error code
   */
  private static getDefaultUserMessage(
    code: ToolExecutionErrorCode,
    toolType?: string,
  ): string {
    const toolName = ToolExecutionError.getToolDisplayName(toolType);

    switch (code) {
      case ToolExecutionErrorCode.TIMEOUT:
        return `A operação ${toolName} está demorando muito. Tente novamente.`;
      case ToolExecutionErrorCode.INVALID_PARAMETERS:
        return 'Os parâmetros fornecidos são inválidos. Você pode reformular sua solicitação?';
      case ToolExecutionErrorCode.UNAUTHORIZED:
        return `Não tenho permissão para executar esta ação ${toolName}. Verifique as credenciais.`;
      case ToolExecutionErrorCode.NOT_FOUND:
        return 'O recurso solicitado não foi encontrado.';
      case ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN:
        return `O serviço ${toolName} está temporariamente indisponível. Tente novamente em alguns instantes.`;
      case ToolExecutionErrorCode.RATE_LIMIT:
        return 'Muitas solicitações. Por favor, aguarde alguns segundos e tente novamente.';
      case ToolExecutionErrorCode.EXTERNAL_SERVICE_ERROR:
        return `O serviço externo ${toolName} está com problemas. Tente novamente mais tarde.`;
      default:
        return `Não consegui executar essa ação ${toolName} agora. Você pode reformular ou tentar novamente?`;
    }
  }

  /**
   * Get display name for tool type
   */
  private static getToolDisplayName(toolType?: string): string {
    if (!toolType) return '';

    const toolNames: Record<string, string> = {
      API: 'de API',
      DATABASE: 'de banco de dados',
      WEBHOOK: 'de webhook',
      EMAIL: 'de envio de email',
      CALENDAR: 'de calendário',
      WEB_SEARCH: 'de busca na web',
      CRM_ACTION: 'de CRM',
      WORKFLOW: 'de workflow',
    };

    return toolNames[toolType] || '';
  }

  /**
   * Determine if error should be reported to Sentry
   */
  private static shouldReportToSentry(code: ToolExecutionErrorCode): boolean {
    // Don't report user errors or expected failures
    const nonCriticalCodes = [
      ToolExecutionErrorCode.INVALID_PARAMETERS,
      ToolExecutionErrorCode.NOT_FOUND,
      ToolExecutionErrorCode.CIRCUIT_BREAKER_OPEN, // Expected when circuit is open
      ToolExecutionErrorCode.RATE_LIMIT,
    ];

    return !nonCriticalCodes.includes(code);
  }
}
