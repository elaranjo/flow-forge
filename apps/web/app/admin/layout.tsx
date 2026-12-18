'use client';

import { ReactNode } from 'react';
import { usePermissions } from '@/hooks/use-permissions';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { useI18n } from '@/providers/i18n-provider';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { isRoot } = usePermissions();
  const { t } = useI18n();

  if (!isRoot) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center min-h-screen p-6">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-brand-foreground mb-2">
              {t('admin.accessDenied.title')}
            </h1>
            <p className="text-brand-muted">{t('admin.accessDenied.description')}</p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return <ProtectedRoute>{children}</ProtectedRoute>;
}
