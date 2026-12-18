import { useSession } from 'next-auth/react';
import { hasPermission, hasAnyPermission, hasAllPermissions, type Permission, type UserRole } from '../lib/permissions';

/**
 * Hook to check user permissions
 */
export function usePermissions() {
  const { data: session } = useSession();
  
  // Get user role from NextAuth session
  const userRole = (session?.user?.role as UserRole) || 'VIEWER';

  return {
    userRole,
    hasPermission: (permission: Permission) => hasPermission(userRole, permission),
    hasAnyPermission: (permissions: Permission[]) => hasAnyPermission(userRole, permissions),
    hasAllPermissions: (permissions: Permission[]) => hasAllPermissions(userRole, permissions),
    isRoot: userRole === 'ROOT',
    isAdmin: userRole === 'ADMIN',
    isManager: userRole === 'MANAGER',
    isMember: userRole === 'MEMBER',
    isViewer: userRole === 'VIEWER',
  };
}
