import { initTRPC, TRPCError } from '@trpc/server';
import { TenantPlan } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import type { IncomingMessage } from 'http';
import { Logger } from '@nestjs/common';
import superjson from 'superjson';
import { ErrorSanitizer } from '../common/errors/error-sanitizer';
import { recordEmailVerificationGateBlock } from '../metrics/business-metrics';

export enum TrpcErrorCode {
  Unauthorized = 'UNAUTHORIZED',
  Forbidden = 'FORBIDDEN',
}

export type Context = {
  prisma: PrismaClient;
  req: IncomingMessage;
  // Tipagens afrouxadas aqui para evitar dependência direta dos tipos gerados do Prisma
  user: any | null;
  tenant: any | null;
  domain: string | null;
};

const logger = new Logger('tRPC');

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error, path, type }) {
    // 1. Log detailed technical error on the server
    if (error.code === 'INTERNAL_SERVER_ERROR') {
      logger.error(`[tRPC Error] ${type} ${path ?? 'unknown'}: ${error.message}`, error.stack);
    } else {
      logger.warn(`[tRPC Client Error] ${type} ${path ?? 'unknown'} (${error.code}): ${error.message}`);
    }

    // 2. Sanitize error for client response (hide internal tables, sql, paths, vars)
    const sanitized = ErrorSanitizer.sanitize(error.cause || error);

    return {
      ...shape,
      message: sanitized.message,
      data: {
        ...shape.data,
        stack: undefined, // Never leak stack trace to client
        code: sanitized.code,
      },
    };
  },
});

export { t };
export const createTRPCRouter = t.router;
export const mergeRouters = t.mergeRouters;
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(({ next, ctx }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: TrpcErrorCode.Unauthorized });
  }

  if (ctx.user.emailVerificationRequired && !ctx.user.emailVerified) {
    recordEmailVerificationGateBlock('trpc');
    throw new TRPCError({ code: TrpcErrorCode.Forbidden, message: 'Email verification required' });
  }

  return next({ ctx });
});

export const requireRootRole = t.middleware(({ ctx, next }) => {
  if (ctx.user?.role !== 'ROOT') {
    throw new TRPCError({ code: TrpcErrorCode.Forbidden, message: 'Root access required' });
  }

  return next({ ctx });
});

// Middleware que garante que o tenant exista e corresponda ao usuário
export const tenantGuard = t.middleware(({ ctx, next }) => {
  if (!ctx.tenant) {
    throw new TRPCError({ code: TrpcErrorCode.Unauthorized, message: 'Tenant required' });
  }

  // Allow ROOT users to operate across tenants (impersonation/super-admin)
  if (ctx.user?.role === 'ROOT') {
    return next({ ctx });
  }

  if (ctx.user && ctx.user.tenantId !== ctx.tenant.id) {
    throw new TRPCError({ code: TrpcErrorCode.Forbidden, message: 'Mismatched tenant' });
  }

  return next({ ctx });
});

// Middleware que bloqueia acesso a recursos CRM para tenants no plano ESSENTIAL
export const requireCrmPlan = t.middleware(({ ctx, next }) => {
  if (!ctx.user || (ctx.user.emailVerificationRequired && !ctx.user.emailVerified)) {
    if (ctx.user?.emailVerificationRequired && !ctx.user.emailVerified) recordEmailVerificationGateBlock('trpc');
    throw new TRPCError({ code: TrpcErrorCode.Forbidden, message: 'Email verification required' });
  }
  if (!ctx.tenant) {
    throw new TRPCError({ code: TrpcErrorCode.Unauthorized, message: 'Tenant required' });
  }

  // Allow ROOT users to bypass plan check
  if (ctx.user?.role === 'ROOT') {
    return next({ ctx });
  }

  if (ctx.tenant.plan === TenantPlan.ESSENTIAL) {
    throw new TRPCError({
      code: TrpcErrorCode.Forbidden,
      message: 'CRM features are not available on the ESSENTIAL plan',
    });
  }

  return next({ ctx });
});

// Procedure pública com gating de plano CRM
export const crmProcedure = publicProcedure.use(requireCrmPlan);

// Procedure protegida com autenticação + gating de plano CRM
export const crmProtectedProcedure = protectedProcedure.use(requireCrmPlan);

// Middleware para recursos avançados de configurações (branding, domínios, pipelines)
export const requireAdvancedPlan = t.middleware(({ ctx, next }) => {
  if (!ctx.user || (ctx.user.emailVerificationRequired && !ctx.user.emailVerified)) {
    if (ctx.user?.emailVerificationRequired && !ctx.user.emailVerified) recordEmailVerificationGateBlock('trpc');
    throw new TRPCError({ code: TrpcErrorCode.Forbidden, message: 'Email verification required' });
  }
  if (!ctx.tenant) {
    throw new TRPCError({ code: TrpcErrorCode.Unauthorized, message: 'Tenant required' });
  }

  // Allow ROOT users to bypass plan check
  if (ctx.user?.role === 'ROOT') {
    return next({ ctx });
  }

  if (ctx.tenant.plan === TenantPlan.ESSENTIAL) {
    throw new TRPCError({
      code: TrpcErrorCode.Forbidden,
      message: 'This feature is not available on the ESSENTIAL plan',
    });
  }

  return next({ ctx });
});

export const advancedProcedure = publicProcedure.use(requireAdvancedPlan);
export const advancedProtectedProcedure = protectedProcedure.use(requireAdvancedPlan);

export type TRPCRouter = ReturnType<typeof createTRPCRouter>;
