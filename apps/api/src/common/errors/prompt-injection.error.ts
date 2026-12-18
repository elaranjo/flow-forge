import { BaseError } from './base.error';

/**
 * Prompt Injection Error Codes
 */
export enum PromptInjectionErrorCode {
  DETECTED = 'PROMPT_INJECTION_DETECTED',
  SUSPICIOUS_PATTERN = 'PROMPT_INJECTION_SUSPICIOUS_PATTERN',
  JAILBREAK_ATTEMPT = 'PROMPT_INJECTION_JAILBREAK_ATTEMPT',
  SYSTEM_PROMPT_LEAK = 'PROMPT_INJECTION_SYSTEM_PROMPT_LEAK',
}

/**
 * Prompt Injection Error
 *
 * Security error thrown when prompt injection attempts are detected
 */
export class PromptInjectionError extends BaseError {
  public readonly detectedPattern?: string;
  public readonly severity: 'low' | 'medium' | 'high';

  constructor(
    message: string,
    code: PromptInjectionErrorCode = PromptInjectionErrorCode.DETECTED,
    metadata: Record<string, any> = {},
    severity: 'low' | 'medium' | 'high' = 'medium',
  ) {
    const detectedPattern = metadata.detectedPattern;

    super(
      message,
      code,
      400,
      {
        ...metadata,
        severity,
        // Redact potentially sensitive content from metadata
        userInput: metadata.userInput ? '[REDACTED]' : undefined,
      },
      PromptInjectionError.getUserMessage(code),
      true, // Always report security issues to Sentry
    );

    this.detectedPattern = detectedPattern;
    this.severity = severity;
  }

  /**
   * Get user-friendly message for error code
   */
  private static getUserMessage(code: PromptInjectionErrorCode): string {
    switch (code) {
      case PromptInjectionErrorCode.JAILBREAK_ATTEMPT:
        return 'Sua mensagem contém padrões não permitidos. Por favor, reformule sua solicitação.';
      case PromptInjectionErrorCode.SYSTEM_PROMPT_LEAK:
        return 'Essa solicitação não pode ser processada. Tente fazer uma pergunta diferente.';
      case PromptInjectionErrorCode.SUSPICIOUS_PATTERN:
        return 'Sua mensagem foi bloqueada por medidas de segurança. Reformule de forma mais simples.';
      default:
        return 'Não foi possível processar sua mensagem. Por favor, reformule sua solicitação.';
    }
  }

  /**
   * Create error from detected pattern
   */
  static fromPattern(
    pattern: string,
    severity: 'low' | 'medium' | 'high' = 'medium',
  ): PromptInjectionError {
    let code = PromptInjectionErrorCode.DETECTED;

    // Classify based on pattern keywords
    if (pattern.includes('jailbreak') || pattern.includes('ignore')) {
      code = PromptInjectionErrorCode.JAILBREAK_ATTEMPT;
    } else if (pattern.includes('system') || pattern.includes('prompt')) {
      code = PromptInjectionErrorCode.SYSTEM_PROMPT_LEAK;
    } else {
      code = PromptInjectionErrorCode.SUSPICIOUS_PATTERN;
    }

    return new PromptInjectionError(
      `Prompt injection detected: ${pattern}`,
      code,
      { detectedPattern: pattern },
      severity,
    );
  }
}
