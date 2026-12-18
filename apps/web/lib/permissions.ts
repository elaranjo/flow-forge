/**
 * Permission system based on user roles
 * Roles: ROOT, ADMIN, MANAGER, MEMBER, VIEWER
 */

import type { UserRole } from '@flowforge/types';
export type { UserRole };

export type Permission =
  // Admin
  | 'admin.panel'
  // CRM Permissions
  | 'leads.create'
  | 'leads.edit'
  | 'leads.delete'
  | 'leads.view'
  | 'leads.export'
  | 'companies.create'
  | 'companies.edit'
  | 'companies.delete'
  | 'companies.view'
  | 'contacts.create'
  | 'contacts.edit'
  | 'contacts.delete'
  | 'contacts.view'
  | 'deals.create'
  | 'deals.edit'
  | 'deals.delete'
  | 'deals.view'
  // Task Permissions
  | 'tasks.create'
  | 'tasks.edit'
  | 'tasks.delete'
  | 'tasks.view'
  | 'tasks.assign'
  // Workflow Permissions
  | 'workflows.create'
  | 'workflows.edit'
  | 'workflows.delete'
  | 'workflows.view'
  | 'workflows.execute'
  // Settings Permissions
  | 'settings.view'
  | 'settings.users'
  // User Management
  | 'users.create'
  | 'users.edit'
  | 'users.delete'
  | 'users.view';

/**
 * Role-based permission matrix
 */
const rolePermissions: Record<UserRole, Permission[]> = {
  ROOT: [
    // ROOT has ALL permissions - super admin
    'admin.panel',
    'leads.create',
    'leads.edit',
    'leads.delete',
    'leads.view',
    'leads.export',
    'companies.create',
    'companies.edit',
    'companies.delete',
    'companies.view',
    'contacts.create',
    'contacts.edit',
    'contacts.delete',
    'contacts.view',
    'deals.create',
    'deals.edit',
    'deals.delete',
    'deals.view',
    'tasks.create',
    'tasks.edit',
    'tasks.delete',
    'tasks.view',
    'tasks.assign',
    'workflows.create',
    'workflows.edit',
    'workflows.delete',
    'workflows.view',
    'workflows.execute',
    'settings.view',
    'settings.users',
    'users.create',
    'users.edit',
    'users.delete',
    'users.view',
  ],
  ADMIN: [
    // Full access to everything
    'leads.create',
    'leads.edit',
    'leads.delete',
    'leads.view',
    'leads.export',
    'companies.create',
    'companies.edit',
    'companies.delete',
    'companies.view',
    'contacts.create',
    'contacts.edit',
    'contacts.delete',
    'contacts.view',
    'deals.create',
    'deals.edit',
    'deals.delete',
    'deals.view',
    'tasks.create',
    'tasks.edit',
    'tasks.delete',
    'tasks.view',
    'tasks.assign',
    'workflows.create',
    'workflows.edit',
    'workflows.delete',
    'workflows.view',
    'workflows.execute',
    'settings.view',
    'settings.users',
    'users.create',
    'users.edit',
    'users.delete',
    'users.view',
  ],
  MANAGER: [
    // Can manage CRM and workflows, but not settings
    'leads.create',
    'leads.edit',
    'leads.delete',
    'leads.view',
    'leads.export',
    'companies.create',
    'companies.edit',
    'companies.delete',
    'companies.view',
    'contacts.create',
    'contacts.edit',
    'contacts.delete',
    'contacts.view',
    'deals.create',
    'deals.edit',
    'deals.delete',
    'deals.view',
    'tasks.create',
    'tasks.edit',
    'tasks.delete',
    'tasks.view',
    'tasks.assign',
    'workflows.create',
    'workflows.edit',
    'workflows.view',
    'workflows.execute',
    'users.view',
  ],
  MEMBER: [
    // Can create and edit own items, view others
    'leads.create',
    'leads.edit',
    'leads.view',
    'companies.view',
    'contacts.create',
    'contacts.edit',
    'contacts.view',
    'deals.create',
    'deals.edit',
    'deals.view',
    'tasks.create',
    'tasks.edit',
    'tasks.view',
    'workflows.view',
    'workflows.execute',
  ],
  VIEWER: [
    // Read-only access
    'leads.view',
    'companies.view',
    'contacts.view',
    'deals.view',
    'tasks.view',
    'workflows.view',
  ],
};

/**
 * Check if a user has a specific permission
 */
export function hasPermission(userRole: UserRole | undefined | null, permission: Permission): boolean {
  if (!userRole) return false;
  if (userRole === 'ROOT') return true;
  return rolePermissions[userRole]?.includes(permission) ?? false;
}

/**
 * Check if a user has any of the specified permissions
 */
export function hasAnyPermission(
  userRole: UserRole | undefined | null,
  permissions: Permission[]
): boolean {
  if (!userRole) return false;
  return permissions.some((permission) => hasPermission(userRole, permission));
}

/**
 * Check if a user has all of the specified permissions
 */
export function hasAllPermissions(
  userRole: UserRole | undefined | null,
  permissions: Permission[]
): boolean {
  if (!userRole) return false;
  return permissions.every((permission) => hasPermission(userRole, permission));
}

/**
 * Get all permissions for a role
 */
export function getRolePermissions(userRole: UserRole): Permission[] {
  return rolePermissions[userRole] || [];
}

/**
 * Check if user can access settings
 */
export function canAccessSettings(userRole: UserRole | undefined | null): boolean {
  return hasPermission(userRole, 'settings.view');
}

/**
 * Check if user can manage users
 */
export function canManageUsers(userRole: UserRole | undefined | null): boolean {
  return hasAnyPermission(userRole, ['users.create', 'users.edit', 'users.delete']);
}
