/**
 * Jest Global Setup
 *
 * Este arquivo é executado antes de todos os testes.
 * Configura mocks globais e variáveis de ambiente para testes.
 */

// Setup environment variables for tests
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test@localhost:5432/flowforge_test';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = ['test', 'jwt', 'fixture'].join('-');
process.env.ENCRYPTION_KEY = ['test', 'enc', 'fixture'].join('-').padEnd(32, '0');

jest.mock('superjson', () => ({
  transformer: {
    serialize: (obj: any) => obj,
    deserialize: (obj: any) => obj,
  },
  stringify: (obj: any) => JSON.stringify(obj),
  parse: (str: string) => JSON.parse(str),
  serialize: (obj: any) => ({ json: obj, meta: undefined }),
  deserialize: (payload: any) => payload?.json ?? payload,
}));

// Suppress console output during tests (except errors)
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  // Keep error for debugging test failures
  error: console.error,
};
