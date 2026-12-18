import { buildPrivacyExportModelPlan } from './privacy-export-scope';

describe('buildPrivacyExportModelPlan', () => {
  it('scopes direct tenant models and excludes credentials, JSON, URLs, and free-form fields', () => {
    const plan = buildPrivacyExportModelPlan('User', { scope: 'TENANT', tenantId: 'tenant-1', subjectUserId: null });

    expect(plan.included).toBe(true);
    expect(plan.where).toEqual({ tenantId: 'tenant-1' });
    expect(plan.select).toHaveProperty('id', true);
    expect(plan.select).toHaveProperty('email', true);
    expect(plan.select).not.toHaveProperty('passwordHash');
    expect(plan.excludedFields).toEqual(expect.arrayContaining([
      { name: 'passwordHash', reason: 'CREDENTIAL_OR_IDENTIFIER' },
      { name: 'emailVerifyToken', reason: 'CREDENTIAL_OR_IDENTIFIER' },
    ]));
  });

  it('scopes inherited tenant records only through declared foreign-key relations', () => {
    const plan = buildPrivacyExportModelPlan('LeadImportRow', { scope: 'TENANT', tenantId: 'tenant-1', subjectUserId: null });

    expect(plan.included).toBe(true);
    expect(plan.where).toEqual({ batch: { is: { tenantId: 'tenant-1' } } });
  });

  it('requires every tenant-bearing path and rejects missing optional scope links', () => {
    const plan = buildPrivacyExportModelPlan('DealAssignment', { scope: 'TENANT', tenantId: 'tenant-1', subjectUserId: null });

    expect(plan.included).toBe(true);
    expect(plan.where).toEqual({
      AND: [
        { deal: { is: { tenantId: 'tenant-1' } } },
        { group: { is: { tenantId: 'tenant-1' } } },
        { assignedUser: { is: { tenantId: 'tenant-1' } } },
      ],
    });
  });

  it('limits self exports to the authenticated subject within the same tenant', () => {
    const plan = buildPrivacyExportModelPlan('CustomerSupportMessage', { scope: 'SELF', tenantId: 'tenant-1', subjectUserId: 'user-1' });

    expect(plan.included).toBe(true);
    expect(plan.where).toEqual({
      AND: [
        { supportCase: { is: { tenantId: 'tenant-1' } } },
        { author: { is: { tenantId: 'tenant-1' } } },
        { author: { is: { id: 'user-1' } } },
      ],
    });
  });

  it('excludes self-scope models without a declared user relationship and global models', () => {
    const request = { scope: 'SELF' as const, tenantId: 'tenant-1', subjectUserId: 'user-1' };
    expect(buildPrivacyExportModelPlan('Company', request)).toMatchObject({ included: false, excludedReason: 'NO_SUBJECT_USER_SCOPE_PATH' });
    expect(buildPrivacyExportModelPlan('BillingOffer', { ...request, scope: 'TENANT' })).toMatchObject({ included: false, excludedReason: 'GLOBAL_SCOPE' });
    expect(buildPrivacyExportModelPlan('ProviderReadinessAudit', { ...request, scope: 'TENANT' })).toMatchObject({ included: false, excludedReason: 'NO_TENANT_SCOPE_PATH' });
  });
});
