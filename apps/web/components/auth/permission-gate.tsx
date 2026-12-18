'use client';

import { ReactNode } from 'react';
import { usePermissions } from '../../hooks/use-permissions';
import type { Permission } from '../../lib/permissions';
import { Alert } from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';

interface PermissionGateProps {
  children: ReactNode;
  permission?: Permission;
  permissions?: Permission[];
  requiredPermissions?: Permission[];
  requireAll?: boolean;
  fallback?: ReactNode;
  showMessage?: boolean;
}

/**
 * Component that conditionally renders children based on user permissions
 */
export function PermissionGate({
  children,
  permission,
  permissions,
  requiredPermissions,
  requireAll = false,
  fallback,
  showMessage = false,
}: PermissionGateProps) {
  const { hasPermission, hasAnyPermission, hasAllPermissions } = usePermissions();
  const { t } = useI18n();

  let hasAccess = false;

  if (permission) {
    hasAccess = hasPermission(permission);
  } else if (permissions || requiredPermissions) {
    const permissionList = permissions ?? requiredPermissions ?? [];
    hasAccess = requireAll
      ? hasAllPermissions(permissionList)
      : hasAnyPermission(permissionList);
  }

  if (!hasAccess) {
    if (showMessage) {
      return (
        <Alert variant="warning">
          <p className="font-medium">{t('permission.deniedTitle')}</p>
          <p className="text-sm">{t('permission.deniedMessage')}</p>
        </Alert>
      );
    }
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
