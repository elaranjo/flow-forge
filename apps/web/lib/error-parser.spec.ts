import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseApiError } from './error-parser';

describe('Error Parser (parseApiError)', () => {
  it('should parse tRPC UNAUTHORIZED error', () => {
    const error = {
      data: { code: 'UNAUTHORIZED' },
      message: 'User is not logged in',
    };
    const parsed = parseApiError(error);
    assert.strictEqual(parsed.title, 'Sessão Expirada ou Não Autenticado');
    assert.strictEqual(parsed.description, 'User is not logged in');
    assert.strictEqual(parsed.code, 'UNAUTHORIZED');
  });

  it('should parse tRPC FORBIDDEN error', () => {
    const error = {
      data: { code: 'FORBIDDEN' },
      message: 'Requires ROOT role',
    };
    const parsed = parseApiError(error);
    assert.strictEqual(parsed.title, 'Acesso Negado');
    assert.strictEqual(parsed.description, 'Requires ROOT role');
  });

  it('should parse tRPC CONFLICT error', () => {
    const error = {
      data: { code: 'CONFLICT' },
      message: 'Slug already taken',
    };
    const parsed = parseApiError(error);
    assert.strictEqual(parsed.title, 'Conflito de Dados');
    assert.strictEqual(parsed.description, 'Slug already taken');
  });

  it('should parse Zod error array in message', () => {
    const error = {
      message: JSON.stringify([
        { path: ['adminEmail'], message: 'Invalid email address' },
        { path: ['name'], message: 'Name is too short' },
      ]),
    };
    const parsed = parseApiError(error);
    assert.ok(parsed.description.includes('adminEmail: Invalid email address'));
    assert.ok(parsed.description.includes('name: Name is too short'));
  });

  it('should identify network disconnection errors', () => {
    const error = new TypeError('Failed to fetch');
    const parsed = parseApiError(error);
    assert.strictEqual(parsed.title, 'Falha de Conexão');
    assert.strictEqual(parsed.isNetworkError, true);
  });

  it('should fallback gracefully for plain string error', () => {
    const parsed = parseApiError('Custom error message');
    assert.strictEqual(parsed.title, 'Erro na Operação');
    assert.strictEqual(parsed.description, 'Custom error message');
  });

  it('should fallback gracefully for null or undefined', () => {
    const parsed = parseApiError(null);
    assert.strictEqual(parsed.title, 'Erro Inesperado');
    assert.strictEqual(parsed.description, 'Ocorreu um erro desconhecido.');
  });
});
