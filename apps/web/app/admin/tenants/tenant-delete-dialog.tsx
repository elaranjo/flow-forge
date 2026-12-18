'use client';

import { Button } from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import { AlertTriangle, X } from 'lucide-react';

interface TenantDeleteDialogProps {
  isOpen: boolean;
  tenant?: {
    id: string;
    name: string;
    slug: string;
  } | null;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting: boolean;
}

export function TenantDeleteDialog({
  isOpen,
  tenant,
  onClose,
  onConfirm,
  isDeleting,
}: TenantDeleteDialogProps) {
  const { t } = useI18n();

  if (!isOpen || !tenant) return null;

  return (
    <div className="fixed inset-0 z-50 bg-brand-surface/80 backdrop-blur-sm flex items-center justify-center">
      <div className="bg-brand-surface border border-brand-border rounded-[3px] shadow-lg w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-brand-border">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-brand-danger" />
            <h2 className="text-lg font-semibold text-brand-foreground">
              {t('admin.tenants.deleteDialog.title')}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-brand-muted hover:text-brand-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-brand-foreground">
            {t('admin.tenants.deleteDialog.description')}
          </p>
          <div className="bg-brand-danger-surface border border-brand-danger/30 rounded-[3px] p-3">
            <p className="text-sm text-brand-danger font-medium font-mono">
              {tenant.name} ({tenant.slug})
            </p>
          </div>
        </div>

        <div className="flex gap-3 justify-end p-6 border-t border-brand-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={isDeleting}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? t('common.actions.delete') : t('admin.tenants.deleteDialog.confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}
