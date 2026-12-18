import { TRPCError } from '@trpc/server';
import { ZodError } from 'zod';

export interface SanitizedErrorResult {
  message: string;
  code: string;
  isClientSafe: boolean;
}

const PRISMA_CODE_TRANSLATIONS: Record<string, string> = {
  P2002: 'Conflito de dados: já existe um registro com estas informações (ex: e-mail ou slug duplicado).',
  P2025: 'O registro solicitado não foi encontrado ou já foi removido.',
  P2003: 'Operação inválida: referência a outro registro associado não foi encontrada.',
  P2014: 'Operação não permitida pois viola uma relação obrigatória entre registros.',
  P2000: 'O valor informado excede o tamanho máximo permitido para o campo.',
  P2001: 'O registro correspondente ao critério de busca não existe.',
  P1000: 'Falha de autenticação com o banco de dados.',
  P1001: 'Falha de conexão com a base de dados. Tente novamente em instantes.',
  P1002: 'O servidor de banco de dados demorou para responder. Tempo limite excedido.',
  P1008: 'Operação cancelada por tempo limite.',
};

const TRPC_SAFE_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: 'Você precisa estar autenticado para realizar esta ação.',
  FORBIDDEN: 'Você não tem permissão para realizar esta operação.',
  NOT_FOUND: 'O recurso solicitado não foi encontrado.',
  BAD_REQUEST: 'Os dados enviados são inválidos. Verifique as informações preenchidas.',
  CONFLICT: 'Conflito com dados existentes no sistema.',
  TOO_MANY_REQUESTS: 'Muitas solicitações em sequência. Aguarde alguns instantes.',
  TIMEOUT: 'A requisição demorou muito para responder. Tente novamente.',
  INTERNAL_SERVER_ERROR: 'Ocorreu um erro interno no servidor ao processar sua solicitação.',
};

// Patterns that indicate internal leaks or sensitive system internals
const SENSITIVE_PATTERNS = [
  /prisma\./i,
  /PrismaClient/i,
  /Raw query failed/i,
  /Invalid `prisma/i,
  /Unique constraint failed/i,
  /Foreign key constraint/i,
  /SELECT\s+.+\s+FROM/i,
  /INSERT\s+INTO/i,
  /UPDATE\s+.+\s+SET/i,
  /DELETE\s+FROM/i,
  /DATABASE_URL/i,
  /JWT_SECRET/i,
  /API_KEY/i,
  /SECRET_KEY/i,
  /postgresql:\/\//i,
  /redis:\/\//i,
  /\/Users\/[\w.-]+/i,
  /\/home\/[\w.-]+/i,
  /\/app\/[\w.-]+/i,
  /node_modules/i,
  /at\s+[\w.<>]+\s+\([\w/.-]+:\d+:\d+\)/, // stack frames
];

export class ErrorSanitizer {
  /**
   * Sanitizes any error and produces a safe, user-friendly message for client responses.
   */
  static sanitize(error: unknown): SanitizedErrorResult {
    if (!error) {
      return {
        message: 'Ocorreu um erro inesperado.',
        code: 'INTERNAL_SERVER_ERROR',
        isClientSafe: true,
      };
    }

    // 1. Handle Zod Validation Errors
    if (error instanceof ZodError) {
      return {
        message: this.formatZodError(error),
        code: 'BAD_REQUEST',
        isClientSafe: true,
      };
    }

    const err = error as Record<string, any>;

    // 2. Handle Prisma Specific Errors (by code)
    const prismaCode = err.code as string | undefined;
    if (prismaCode && PRISMA_CODE_TRANSLATIONS[prismaCode]) {
      return {
        message: PRISMA_CODE_TRANSLATIONS[prismaCode],
        code: prismaCode === 'P2002' ? 'CONFLICT' : prismaCode === 'P2025' ? 'NOT_FOUND' : 'BAD_REQUEST',
        isClientSafe: true,
      };
    }

    // Check if error name or constructor is from Prisma
    if (
      err.name?.includes('Prisma') ||
      err.constructor?.name?.includes('Prisma') ||
      (typeof err.message === 'string' && (err.message.includes('PrismaClient') || err.message.includes('prisma.')))
    ) {
      return {
        message: 'Falha na operação de banco de dados. Os dados enviados não puderam ser processados.',
        code: 'BAD_REQUEST',
        isClientSafe: true,
      };
    }

    // 3. Handle TRPC Errors
    if (error instanceof TRPCError || err.name === 'TRPCError') {
      const code = err.code || 'INTERNAL_SERVER_ERROR';
      const rawMessage = err.message || '';

      // If the message is sensitive, mask it with the default friendly message for that code
      if (this.containsSensitiveInfo(rawMessage)) {
        return {
          message: TRPC_SAFE_MESSAGES[code] || TRPC_SAFE_MESSAGES.INTERNAL_SERVER_ERROR,
          code,
          isClientSafe: true,
        };
      }

      // If it's an explicit business message, return it safely cleaned
      return {
        message: this.cleanMessage(rawMessage) || TRPC_SAFE_MESSAGES[code] || TRPC_SAFE_MESSAGES.INTERNAL_SERVER_ERROR,
        code,
        isClientSafe: true,
      };
    }

    // 4. Handle Standard Error
    const rawMessage = typeof err.message === 'string' ? err.message : '';
    if (rawMessage && !this.containsSensitiveInfo(rawMessage)) {
      // Check if it's a known generic message
      return {
        message: this.cleanMessage(rawMessage),
        code: 'INTERNAL_SERVER_ERROR',
        isClientSafe: false,
      };
    }

    // 5. Default fallback
    return {
      message: TRPC_SAFE_MESSAGES.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      isClientSafe: false,
    };
  }

  /**
   * Checks if a string contains internal or sensitive technical patterns.
   */
  static containsSensitiveInfo(text: string): boolean {
    if (!text) return false;
    return SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
  }

  /**
   * Formats Zod validation issues into clean field errors.
   */
  static formatZodError(error: ZodError): string {
    if (!error.issues || error.issues.length === 0) {
      return 'Dados de entrada inválidos.';
    }

    return error.issues
      .map((issue) => {
        const field = issue.path && issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${field}${issue.message}`;
      })
      .join('; ');
  }

  /**
   * Strips file paths and stack lines from messages.
   */
  private static cleanMessage(text: string): string {
    return text
      .replace(/\/[\w./-]+\.(ts|js|json|prisma)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
}
