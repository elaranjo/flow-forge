import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import * as Sentry from '@sentry/node';
import { BaseError } from '../errors/base.error';
import { ErrorSanitizer } from '../errors/error-sanitizer';

let isSentryInitialized = false;

function initSentryIfNeeded() {
  const dsn = process.env.SENTRY_DSN;
  if (dsn && !isSentryInitialized) {
    try {
      Sentry.init({
        dsn,
        environment: process.env.NODE_ENV || 'development',
        tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
        release: process.env.APP_VERSION || 'flowforge-api@0.0.1',
      });
      isSentryInitialized = true;
    } catch (e) {
      // Ignore init errors in non-standard runtimes
    }
  }
}

/**
 * Global Exception Filter
 *
 * Captures all unhandled errors and provides:
 * - Structured logging with context (tenantId, agentId, conversationId)
 * - User-friendly error messages
 * - Sentry reporting for critical errors
 * - Consistent error response format
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Extract context from request
    const context = this.extractContext(request);

    // Determine error details
    const errorDetails = this.getErrorDetails(exception);

    // Log error with full context
    this.logError(exception, errorDetails, context, request);

    // Report to Sentry if needed
    if (errorDetails.reportToSentry) {
      this.reportToSentry(exception, errorDetails, context, request);
    }

    // Send response
    if (errorDetails.statusCode === HttpStatus.TOO_MANY_REQUESTS && errorDetails.metadata?.retryAfterSeconds) {
      response.setHeader('Retry-After', String(errorDetails.metadata.retryAfterSeconds));
    }
    response.status(errorDetails.statusCode).json({
      success: false,
      error: {
        code: errorDetails.code,
        message: errorDetails.userMessage,
        statusCode: errorDetails.statusCode,
        ...(errorDetails.metadata && { metadata: errorDetails.metadata }),
      },
      timestamp: new Date().toISOString(),
      path: request.url,
      ...(context.tenantId && { tenantId: context.tenantId }),
    });
  }

  /**
   * Extract context information from request
   */
  private extractContext(request: Request): {
    tenantId?: string;
    agentId?: string;
    conversationId?: string;
    userId?: string;
  } {
    const body = request.body || {};
    const query = request.query || {};
    const headers = request.headers || {};

    return {
      tenantId:
        body.tenantId ||
        query.tenantId ||
        headers['x-tenant-id'] ||
        (request as any).tenantId,
      agentId:
        body.agentId || query.agentId || headers['x-agent-id'] || (request as any).agentId,
      conversationId:
        body.conversationId ||
        query.conversationId ||
        headers['x-conversation-id'] ||
        (request as any).conversationId,
      userId: (request as any).user?.id || headers['x-user-id'],
    };
  }

  /**
   * Get error details from exception
   */
  private getErrorDetails(exception: unknown): {
    statusCode: number;
    code: string;
    message: string;
    userMessage: string;
    metadata?: Record<string, any>;
    reportToSentry: boolean;
    stack?: string;
  } {
    if (exception instanceof BaseError) {
      return {
        statusCode: exception.statusCode,
        code: exception.code,
        message: exception.message,
        userMessage: exception.getUserMessage(),
        metadata: exception.metadata,
        reportToSentry: exception.reportToSentry,
        stack: exception.stack,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const retryAfterSeconds = typeof response === 'object' && response !== null
        ? Number((response as Record<string, unknown>).retryAfterSeconds)
        : NaN;
      const rawMessage =
        typeof response === 'string' ? response : (response as any).message || exception.message;
      const sanitized = ErrorSanitizer.sanitize(exception);

      const isSafe = typeof rawMessage === 'string' && !ErrorSanitizer.containsSensitiveInfo(rawMessage);

      return {
        statusCode: status,
        code: `HTTP_${status}`,
        message: exception.message,
        userMessage: isSafe ? rawMessage : sanitized.message || this.getDefaultUserMessage(status),
        metadata: status === HttpStatus.TOO_MANY_REQUESTS && Number.isSafeInteger(retryAfterSeconds) && retryAfterSeconds > 0
          ? { retryAfterSeconds }
          : undefined,
        reportToSentry: status >= 500,
        stack: exception.stack,
      };
    }

    const sanitized = ErrorSanitizer.sanitize(exception);
    const error = exception as Error;
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: sanitized.code || 'INTERNAL_SERVER_ERROR',
      message: error?.message || 'Unknown error occurred',
      userMessage: sanitized.message || 'Ocorreu um erro inesperado. Por favor, tente novamente.',
      reportToSentry: true,
      stack: error?.stack,
    };
  }

  /**
   * Log error with full context
   */
  private logError(
    exception: unknown,
    errorDetails: {
      statusCode: number;
      code: string;
      message: string;
      userMessage: string;
      metadata?: Record<string, any>;
      stack?: string;
    },
    context: {
      tenantId?: string;
      agentId?: string;
      conversationId?: string;
      userId?: string;
    },
    request: Request,
  ): void {
    const logData = {
      code: errorDetails.code,
      statusCode: errorDetails.statusCode,
      message: errorDetails.message,
      userMessage: errorDetails.userMessage,
      path: request.url,
      method: request.method,
      ...context,
      ...(errorDetails.metadata && { metadata: errorDetails.metadata }),
    };

    if (errorDetails.statusCode >= 500) {
      this.logger.error(
        `Server Error: ${errorDetails.code} - ${errorDetails.message}`,
        errorDetails.stack,
        JSON.stringify(logData, null, 2),
      );
    } else if (errorDetails.statusCode >= 400) {
      this.logger.warn(
        `Client Error: ${errorDetails.code} - ${errorDetails.message}`,
        JSON.stringify(logData, null, 2),
      );
    } else {
      this.logger.log(
        `Error: ${errorDetails.code} - ${errorDetails.message}`,
        JSON.stringify(logData, null, 2),
      );
    }
  }

  /**
   * Report critical errors to Sentry with enriched context
   */
  private reportToSentry(
    exception: unknown,
    errorDetails: {
      statusCode: number;
      code: string;
      message: string;
      metadata?: Record<string, any>;
    },
    context: {
      tenantId?: string;
      agentId?: string;
      conversationId?: string;
      userId?: string;
    },
    request?: Request,
  ): void {
    initSentryIfNeeded();

    if (isSentryInitialized) {
      try {
        Sentry.withScope((scope) => {
          scope.setLevel(errorDetails.statusCode >= 500 ? 'error' : 'warning');
          scope.setTags({
            code: errorDetails.code,
            statusCode: String(errorDetails.statusCode),
            ...(context.tenantId && { tenantId: context.tenantId }),
            ...(context.agentId && { agentId: context.agentId }),
            environment: process.env.NODE_ENV || 'development',
          });
          if (request) {
            scope.setContext('request', {
              path: request.url,
              method: request.method,
              headers: request.headers,
            });
          }
          scope.setExtras({
            conversationId: context.conversationId,
            userId: context.userId,
            metadata: errorDetails.metadata,
          });
          if (context.userId) {
            scope.setUser({ id: context.userId });
          }

          Sentry.captureException(
            exception instanceof Error ? exception : new Error(errorDetails.message),
          );
        });
      } catch (err) {
        this.logger.warn(`Failed to capture exception in Sentry: ${err}`);
      }
    }

    this.logger.debug(
      `[Sentry] Error processed: ${errorDetails.code}`,
      JSON.stringify({
        code: errorDetails.code,
        statusCode: errorDetails.statusCode,
        message: errorDetails.message,
        context,
        metadata: errorDetails.metadata,
      }),
    );
  }

  /**
   * Get default user-friendly message for HTTP status
   */
  private getDefaultUserMessage(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'A solicitação contém dados inválidos. Por favor, verifique e tente novamente.';
      case HttpStatus.UNAUTHORIZED:
        return 'Você precisa estar autenticado para acessar este recurso.';
      case HttpStatus.FORBIDDEN:
        return 'Você não tem permissão para acessar este recurso.';
      case HttpStatus.NOT_FOUND:
        return 'O recurso solicitado não foi encontrado.';
      case HttpStatus.CONFLICT:
        return 'Conflito com o estado atual do recurso. Por favor, atualize e tente novamente.';
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'Não foi possível processar sua solicitação. Verifique os dados enviados.';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'Muitas solicitações. Por favor, aguarde alguns instantes e tente novamente.';
      case HttpStatus.INTERNAL_SERVER_ERROR:
        return 'Ocorreu um erro no servidor. Nossa equipe foi notificada.';
      case HttpStatus.BAD_GATEWAY:
        return 'Erro ao comunicar com serviço externo. Tente novamente em breve.';
      case HttpStatus.SERVICE_UNAVAILABLE:
        return 'Serviço temporariamente indisponível. Por favor, tente novamente em alguns minutos.';
      case HttpStatus.GATEWAY_TIMEOUT:
        return 'A solicitação demorou muito tempo. Por favor, tente novamente.';
      default:
        return 'Ocorreu um erro ao processar sua solicitação.';
    }
  }
}
