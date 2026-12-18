import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  canAccessSettings,
  canManageUsers,
} from './permissions';

describe('Web Permissions System (RBAC Matrix)', () => {
  it('ROOT should have all permissions including admin.panel', () => {
    assert.strictEqual(hasPermission('ROOT', 'admin.panel'), true);
    assert.strictEqual(hasPermission('ROOT', 'settings.users'), true);
    assert.strictEqual(canAccessSettings('ROOT'), true);
    assert.strictEqual(canManageUsers('ROOT'), true);
  });

  it('ADMIN should manage users and settings but not admin.panel control plane', () => {
    assert.strictEqual(hasPermission('ADMIN', 'admin.panel'), false);
    assert.strictEqual(hasPermission('ADMIN', 'settings.view'), true);
    assert.strictEqual(hasPermission('ADMIN', 'users.create'), true);
    assert.strictEqual(canAccessSettings('ADMIN'), true);
  });

  it('MANAGER should manage CRM and workflows but not settings', () => {
    assert.strictEqual(hasPermission('MANAGER', 'leads.create'), true);
    assert.strictEqual(hasPermission('MANAGER', 'workflows.edit'), true);
    assert.strictEqual(hasPermission('MANAGER', 'settings.view'), false);
    assert.strictEqual(canAccessSettings('MANAGER'), false);
  });

  it('MEMBER should not be able to delete leads or manage settings', () => {
    assert.strictEqual(hasPermission('MEMBER', 'leads.create'), true);
    assert.strictEqual(hasPermission('MEMBER', 'leads.delete'), false);
    assert.strictEqual(hasPermission('MEMBER', 'companies.create'), false);
    assert.strictEqual(hasPermission('MEMBER', 'settings.view'), false);
  });

  it('VIEWER should have strictly read-only access', () => {
    assert.strictEqual(hasPermission('VIEWER', 'leads.view'), true);
    assert.strictEqual(hasPermission('VIEWER', 'leads.create'), false);
    assert.strictEqual(hasPermission('VIEWER', 'leads.edit'), false);
    assert.strictEqual(hasPermission('VIEWER', 'workflows.execute'), false);
  });

  it('undefined or null role should return false for all permissions', () => {
    assert.strictEqual(hasPermission(undefined, 'leads.view'), false);
    assert.strictEqual(hasPermission(null, 'leads.view'), false);
    assert.strictEqual(hasAnyPermission(undefined, ['leads.view']), false);
    assert.strictEqual(hasAllPermissions(null, ['leads.view']), false);
  });
});
