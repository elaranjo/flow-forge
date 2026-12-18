import { BaseError } from './base.error';

/**
 * Agent Configuration Error Codes
 */
export enum AgentConfigurationErrorCode {
  MISSING_CONFIGURATION = 'AGENT_MISSING_CONFIGURATION',
  INVALID_CONFIGURATION = 'AGENT_INVALID_CONFIGURATION',
  MISSING_CREDENTIALS = 'AGENT_MISSING_CREDENTIALS',
  INVALID_MODEL = 'AGENT_INVALID_MODEL',
  MISSING_TOOLS = 'AGENT_MISSING_TOOLS',
  INVALID_PROMPT = 'AGENT_INVALID_PROMPT',
  DISABLED = 'AGENT_DISABLED',
}

/**
 * Agent Configuration Error
 *
 * Errors related to agent configuration (missing config, invalid setup, etc.)
 */
export class AgentConfigurationError extends BaseError {
  public readonly agentId?: string;
  public readonly configField?: string;

  constructor(
    message: string,
    code: AgentConfigurationErrorCode = AgentConfigurationErrorCode.INVALID_CONFIGURATION,
    metadata: Record<string, any> = {},
    userMessage?: string,
  ) {
    const statusCode = 400; // Configuration errors are always client errors

    const agentId = metadata.agentId;
    const configField = metadata.configField;

    super(
      message,
      code,
      statusCode,
      metadata,
      userMessage || AgentConfigurationError.getDefaultUserMessage(code),
      true, // Always report configuration errors to Sentry
    );

    this.agentId = agentId;
    this.configField = configField;
  }

  /**
   * Get default user-friendly message for error code
   */
  private static getDefaultUserMessage(code: AgentConfigurationErrorCode): string {
    switch (code) {
      case AgentConfigurationErrorCode.MISSING_CONFIGURATION:
        return 'O agente não está configurado corretamente. Entre em contato com o administrador.';
      case AgentConfigurationErrorCode.INVALID_CONFIGURATION:
        return 'A configuração do agente contém erros. Por favor, verifique as configurações.';
      case AgentConfigurationErrorCode.MISSING_CREDENTIALS:
        return 'As credenciais necessárias não foram configuradas. Entre em contato com o suporte.';
      case AgentConfigurationErrorCode.INVALID_MODEL:
        return 'O modelo de IA configurado é inválido. Verifique a configuração do agente.';
      case AgentConfigurationErrorCode.MISSING_TOOLS:
        return 'O agente não possui ferramentas configuradas. Configure ao menos uma ferramenta.';
      case AgentConfigurationErrorCode.INVALID_PROMPT:
        return 'O prompt do agente contém erros. Revise a configuração do prompt.';
      case AgentConfigurationErrorCode.DISABLED:
        return 'Este agente está desativado. Ative-o nas configurações para usar.';
      default:
        return 'Erro de configuração do agente. Entre em contato com o suporte.';
    }
  }
}
