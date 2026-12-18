import { validateLocalEmailSandboxFixtureEnvironment } from './local-email-sandbox-fixture-guard';

describe('local email sandbox fixture environment guard', () => {
  const safeEnvironment = {
    NODE_ENV: 'development',
    EMAIL_LOCAL_SANDBOX_ENABLED: 'true',
    DATABASE_URL: 'postgresql://local:local@127.0.0.1:5432/flowforge',
    LOCAL_EMAIL_SANDBOX_PASSWORD: 'local-only-password',
  };

  it('accepts explicitly enabled development fixtures on loopback', () => {
    expect(validateLocalEmailSandboxFixtureEnvironment(safeEnvironment as NodeJS.ProcessEnv)).toEqual({
      connectionString: safeEnvironment.DATABASE_URL,
      password: safeEnvironment.LOCAL_EMAIL_SANDBOX_PASSWORD,
    });
  });

  it('refuses production, disabled flags, remote databases and short passwords', () => {
    expect(() => validateLocalEmailSandboxFixtureEnvironment({ ...safeEnvironment, NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toThrow('NODE_ENV=development/test');
    expect(() => validateLocalEmailSandboxFixtureEnvironment({ ...safeEnvironment, EMAIL_LOCAL_SANDBOX_ENABLED: 'false' } as NodeJS.ProcessEnv)).toThrow('EMAIL_LOCAL_SANDBOX_ENABLED=true');
    expect(() => validateLocalEmailSandboxFixtureEnvironment({ ...safeEnvironment, DATABASE_URL: 'postgresql://local:local@db.example.test:5432/flowforge' } as NodeJS.ProcessEnv)).toThrow('localhost or loopback');
    expect(() => validateLocalEmailSandboxFixtureEnvironment({ ...safeEnvironment, LOCAL_EMAIL_SANDBOX_PASSWORD: 'short' } as NodeJS.ProcessEnv)).toThrow('at least 12 characters');
  });
});
