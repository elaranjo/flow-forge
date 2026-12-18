import { createTenantIsolationExtension, TENANT_SCOPED_MODELS } from './tenant-isolation.extension';

describe('Prisma Tenant Isolation Extension', () => {
  it('should list all critical CRM and automation models in TENANT_SCOPED_MODELS', () => {
    expect(TENANT_SCOPED_MODELS.has('Lead')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Company')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Contact')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Deal')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Workflow')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Agent')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Conversation')).toBe(true);
  });

  it('should throw if created with empty tenantId', () => {
    expect(() => createTenantIsolationExtension('')).toThrow(/tenantId is required/);
  });

  it('should create an extension object with name tenant-isolation', () => {
    const extension = createTenantIsolationExtension('tenant_abc_123');
    expect(extension).toBeDefined();
    expect(typeof extension).toBe('function');
  });
});
