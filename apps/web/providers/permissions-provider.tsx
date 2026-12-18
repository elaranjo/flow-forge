'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useSession } from 'next-auth/react';

import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  type Permission,
  type UserRole,
} from '@/lib/permissions';

interface PermissionsContextValue {
  userRole: UserRole;
  hasPermission: (permission: Permission) => boolean;
  hasAnyPermission: (permissions: Permission[]) => boolean;
  hasAllPermissions: (permissions: Permission[]) => boolean;
  isRoot: boolean;
  isAdmin: boolean;
  isManager: boolean;
  isMember: boolean;
  isViewer: boolean;
}

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

export function PermissionsProvider({
  children,
  initialRole,
}: {
  children: ReactNode;
  initialRole?: UserRole | null;
}) {
  const { data: session } = useSession();
  const fallbackRole = (session?.user?.role as UserRole) || 'VIEWER';
  const userRole = initialRole ?? fallbackRole ?? 'VIEWER';

  const value = useMemo<PermissionsContextValue>(
    () => ({
      userRole,
      hasPermission: (permission: Permission) => hasPermission(userRole, permission),
      hasAnyPermission: (permissions: Permission[]) => hasAnyPermission(userRole, permissions),
      hasAllPermissions: (permissions: Permission[]) => hasAllPermissions(userRole, permissions),
      isRoot: userRole === 'ROOT',
      isAdmin: userRole === 'ADMIN',
      isManager: userRole === 'MANAGER',
      isMember: userRole === 'MEMBER',
      isViewer: userRole === 'VIEWER',
    }),
    [userRole],
  );

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissionsContext() {
  const context = useContext(PermissionsContext);
  if (!context) {
    throw new Error('PermissionsProvider is missing in the component tree');
  }
  return context;
}
