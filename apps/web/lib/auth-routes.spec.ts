import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('Auth Routing & Access Policies', () => {
  const publicRoutes = [
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/privacy',
    '/terms',
    '/api/auth',
    '/favicon.ico',
    '/_next',
    '/api/trpc',
  ];

  const isPublicRoute = (pathname: string) => {
    return publicRoutes.some((route) => pathname.startsWith(route));
  };

  it('should classify password recovery routes as public', () => {
    assert.strictEqual(isPublicRoute('/forgot-password'), true);
    assert.strictEqual(isPublicRoute('/reset-password'), true);
    assert.strictEqual(isPublicRoute('/login'), true);
    assert.strictEqual(isPublicRoute('/register'), true);
  });

  it('should protect application and backoffice routes', () => {
    assert.strictEqual(isPublicRoute('/forge'), false);
    assert.strictEqual(isPublicRoute('/forge/crm/leads'), false);
    assert.strictEqual(isPublicRoute('/forge/inbox'), false);
    assert.strictEqual(isPublicRoute('/backoffice'), false);
    assert.strictEqual(isPublicRoute('/backoffice/tenants'), false);
    assert.strictEqual(isPublicRoute('/settings/api-keys'), false);
  });

  it('should allow legal and static routes', () => {
    assert.strictEqual(isPublicRoute('/privacy'), true);
    assert.strictEqual(isPublicRoute('/terms'), true);
    assert.strictEqual(isPublicRoute('/favicon.ico'), true);
  });

  describe('Route Redirection Mappings (next.config.mjs logic)', () => {
    const redirectMappings: Record<string, string> = {
      '/dashboard': '/forge',
      '/admin/tenants': '/backoffice/tenants',
      '/admin/models': '/backoffice/configuration',
      '/admin/credentials': '/backoffice/configuration',
      '/admin/agents': '/forge/agents/marketplace',
      '/admin/knowledge': '/forge/agents/knowledge',
      '/admin/analytics': '/backoffice',
      '/admin/clients': '/forge/admin/branding',
      '/admin': '/backoffice',
      '/inbox': '/forge/inbox',
    };

    const resolveRedirect = (path: string): string => {
      if (redirectMappings[path]) return redirectMappings[path];
      if (path.startsWith('/crm/')) return path.replace('/crm/', '/forge/crm/');
      if (path.startsWith('/agents/')) return path.replace('/agents/', '/forge/agents/');
      if (path.startsWith('/settings/')) return path.replace('/settings/', '/forge/admin/');
      return path;
    };

    it('should map legacy admin routes to modern backoffice and forge destinations', () => {
      assert.strictEqual(resolveRedirect('/dashboard'), '/forge');
      assert.strictEqual(resolveRedirect('/admin/tenants'), '/backoffice/tenants');
      assert.strictEqual(resolveRedirect('/admin/agents'), '/forge/agents/marketplace');
      assert.strictEqual(resolveRedirect('/admin/knowledge'), '/forge/agents/knowledge');
      assert.strictEqual(resolveRedirect('/inbox'), '/forge/inbox');
    });

    it('should rewrite CRM subpaths to /forge/crm/*', () => {
      assert.strictEqual(resolveRedirect('/crm/leads'), '/forge/crm/leads');
      assert.strictEqual(resolveRedirect('/crm/deals'), '/forge/crm/deals');
      assert.strictEqual(resolveRedirect('/crm/automations'), '/forge/crm/automations');
      assert.strictEqual(resolveRedirect('/crm/jobs'), '/forge/crm/jobs');
      assert.strictEqual(resolveRedirect('/crm/leads/lead-123/edit'), '/forge/crm/leads/lead-123/edit');
    });

    it('should rewrite Settings subpaths to /forge/admin/*', () => {
      assert.strictEqual(resolveRedirect('/settings/users'), '/forge/admin/users');
      assert.strictEqual(resolveRedirect('/settings/integrations/whatsapp'), '/forge/admin/integrations/whatsapp');
      assert.strictEqual(resolveRedirect('/settings/security/encryption'), '/forge/admin/security/encryption');
      assert.strictEqual(resolveRedirect('/settings/services/srv-1/availability'), '/forge/admin/services/srv-1/availability');
    });
  });
});

