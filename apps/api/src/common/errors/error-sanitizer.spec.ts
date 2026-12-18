import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ErrorSanitizer } from './error-sanitizer';

describe('ErrorSanitizer (Backend Security & Masking)', () => {
  describe('Prisma Error Sanitization', () => {
    it('should mask Prisma P2002 unique constraint error into friendly conflict message', () => {
      const prismaError = {
        code: 'P2002',
        message: 'Unique constraint failed on the fields: (`email`)',
        name: 'PrismaClientKnownRequestError',
      };

      const result = ErrorSanitizer.sanitize(prismaError);
      expect(result.code).toBe('CONFLICT');
      expect(result.message).toBe(
        'Conflito de dados: já existe um registro com estas informações (ex: e-mail ou slug duplicado).',
      );
      expect(result.message).not.toContain('Unique constraint failed');
      expect(result.message).not.toContain('email');
    });

    it('should mask Prisma P2025 record not found error', () => {
      const prismaError = {
        code: 'P2025',
        message: 'An operation failed because it depends on one or more records that were required but not found. Record to update not found.',
        name: 'PrismaClientKnownRequestError',
      };

      const result = ErrorSanitizer.sanitize(prismaError);
      expect(result.code).toBe('NOT_FOUND');
      expect(result.message).toBe(
        'O registro solicitado não foi encontrado ou já foi removido.',
      );
    });

    it('should mask generic PrismaClient invocation errors without exposing schema models', () => {
      const rawPrismaError = {
        name: 'PrismaClientValidationError',
        message: '\nInvalid `prisma.lead.findUnique()` invocation:\nTable "Tenant" does not exist in the current database.',
      };

      const result = ErrorSanitizer.sanitize(rawPrismaError);
      expect(result.message).toBe(
        'Falha na operação de banco de dados. Os dados enviados não puderam ser processados.',
      );
      expect(result.message).not.toContain('prisma.lead');
      expect(result.message).not.toContain('Tenant');
    });
  });

  describe('SQL & Database Leak Prevention', () => {
    it('should scrub raw SQL queries from error messages', () => {
      const sqlError = new Error(
        'Raw query failed: SELECT id, passwordHash FROM "User" WHERE email = \'admin@secret.com\'',
      );

      const result = ErrorSanitizer.sanitize(sqlError);
      expect(result.message).not.toContain('SELECT');
      expect(result.message).not.toContain('passwordHash');
      expect(result.message).not.toContain('"User"');
      expect(result.message).toBe(
        'Ocorreu um erro interno no servidor ao processar sua solicitação.',
      );
    });
  });

  describe('Path & Secret Leak Prevention', () => {
    it('should mask internal filesystem paths and stack traces', () => {
      const pathError = new Error(
        'Error at /Users/developer/flowforge/apps/api/src/modules/auth/auth.service.ts:120:15',
      );

      const result = ErrorSanitizer.sanitize(pathError);
      expect(result.message).not.toContain('/Users/developer');
      expect(result.message).not.toContain('auth.service.ts');
    });

    it('should mask connection strings and secret environment variables', () => {
      const envError = new Error(
        'Connection failed for DATABASE_URL=postgresql://postgres:mysecretpassword@localhost:5432/flowforge',
      );

      const result = ErrorSanitizer.sanitize(envError);
      expect(result.message).not.toContain('DATABASE_URL');
      expect(result.message).not.toContain('mysecretpassword');
      expect(result.message).not.toContain('postgresql://');
    });
  });

  describe('Zod Validation Error Formatting', () => {
    it('should format Zod schema validation errors cleanly', () => {
      const schema = z.object({
        name: z.string().min(3, 'Nome muito curto'),
        email: z.string().email('E-mail inválido'),
      });

      try {
        schema.parse({ name: 'A', email: 'not-an-email' });
      } catch (err) {
        const result = ErrorSanitizer.sanitize(err);
        expect(result.code).toBe('BAD_REQUEST');
        expect(result.message).toContain('name: Nome muito curto');
        expect(result.message).toContain('email: E-mail inválido');
      }
    });
  });

  describe('Safe TRPC Business Errors', () => {
    it('should preserve explicit, safe business messages in TRPCErrors', () => {
      const trpcError = new TRPCError({
        code: 'CONFLICT',
        message: 'Slug already taken by another organization',
      });

      const result = ErrorSanitizer.sanitize(trpcError);
      expect(result.code).toBe('CONFLICT');
      expect(result.message).toBe('Slug already taken by another organization');
    });

    it('should mask sensitive messages even if thrown as TRPCError', () => {
      const leakyTrpcError = new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to connect to redis://redis-master:6379 with JWT_SECRET',
      });

      const result = ErrorSanitizer.sanitize(leakyTrpcError);
      expect(result.message).not.toContain('redis://');
      expect(result.message).not.toContain('JWT_SECRET');
      expect(result.message).toBe(
        'Ocorreu um erro interno no servidor ao processar sua solicitação.',
      );
    });
  });

  describe('Fallback & Edge Cases', () => {
    it('should return safe message when error is null or undefined', () => {
      const resultNull = ErrorSanitizer.sanitize(null);
      expect(resultNull.message).toBe('Ocorreu um erro inesperado.');
      expect(resultNull.code).toBe('INTERNAL_SERVER_ERROR');

      const resultUndefined = ErrorSanitizer.sanitize(undefined);
      expect(resultUndefined.message).toBe('Ocorreu um erro inesperado.');
    });
  });
});
