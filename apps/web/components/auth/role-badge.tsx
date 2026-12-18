'use client';

import { usePermissions } from '../../hooks/use-permissions';
import { Badge } from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import type { UserRole } from '@/lib/permissions';

interface RoleBadgeProps {
  className?: string;
}

/**
 * Component that displays the current user's role
 */
export function RoleBadge({ className }: RoleBadgeProps) {
  const { userRole } = usePermissions();
  const { t } = useI18n();

  const roleVariantMap: Record<UserRole, 'indigo' | 'destructive' | 'cyan' | 'success' | 'secondary'> = {
    ROOT: 'indigo',
    ADMIN: 'destructive',
    MANAGER: 'cyan',
    MEMBER: 'success',
    VIEWER: 'secondary',
  };

  const roleLabels: Record<UserRole, string> = {
    ROOT: t('roles.root'),
    ADMIN: t('roles.admin'),
    MANAGER: t('roles.manager'),
    MEMBER: t('roles.member'),
    VIEWER: t('roles.viewer'),
  };

  return (
    <Badge
      variant={roleVariantMap[userRole] || 'secondary'}
      className={className}
    >
      {roleLabels[userRole] || userRole}
    </Badge>
  );
}
