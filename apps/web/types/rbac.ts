/**
 * TypeScript interfaces for RBAC system
 */

import type { UserRole } from '@flowforge/types';
export type { UserRole };

export interface User {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  tenantId: string;
  emailVerified: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
  customRoles?: UserCustomRole[];
}

export interface CustomRole {
  id: string;
  name: string;
  description: string | null;
  tenantId: string;
  createdAt: Date;
  updatedAt: Date;
  permissions: RolePermission[];
  _count?: {
    users: number;
  };
}

export interface Permission {
  id: string;
  name: string;
  description: string | null;
  category: string;
  createdAt: Date;
}

export interface RolePermission {
  id: string;
  roleId: string;
  permissionId: string;
  permission: Permission;
}

export interface UserCustomRole {
  id: string;
  userId: string;
  roleId: string;
  role: CustomRole;
  assignedAt: Date;
  assignedBy: string | null;
}

export interface UserGroup {
  id: string;
  name: string;
  description: string | null;
  tenantId: string;
  createdAt: Date;
  updatedAt: Date;
  _count?: {
    members: number;
  };
}

export interface ResourcePermission {
  id: string;
  userId?: string;
  groupId?: string;
  resourceType: 'PIPELINE' | 'WORKFLOW' | 'DASHBOARD' | 'REPORT';
  resourceId: string;
  permission: 'VIEW' | 'EDIT' | 'DELETE' | 'EXECUTE' | 'MANAGE';
  createdAt: Date;
  user?: User;
  group?: UserGroup;
}

export interface ApiKey {
  id: string;
  name: string;
  description: string | null;
  keyPrefix: string;
  scopes: string[];
  userId: string;
  tenantId: string;
  isActive: boolean;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
