export function validateLocalEmailSandboxFixtureEnvironment(env: NodeJS.ProcessEnv): { connectionString: string; password: string } {
  if (!['development', 'test'].includes(env.NODE_ENV ?? '') || env.EMAIL_LOCAL_SANDBOX_ENABLED !== 'true') {
    throw new Error('Local fixtures require NODE_ENV=development/test and EMAIL_LOCAL_SANDBOX_ENABLED=true.');
  }
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  let database: URL;
  try { database = new URL(connectionString); } catch { throw new Error('DATABASE_URL must be a valid local PostgreSQL URL.'); }
  if (!['localhost', '127.0.0.1', '::1'].includes(database.hostname)) {
    throw new Error('Refusing to seed: DATABASE_URL must point to localhost or loopback.');
  }
  const password = env.LOCAL_EMAIL_SANDBOX_PASSWORD;
  if (!password || password.length < 12) throw new Error('Set LOCAL_EMAIL_SANDBOX_PASSWORD to a local-only password of at least 12 characters.');
  return { connectionString, password };
}
