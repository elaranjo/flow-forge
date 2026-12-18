'use client';

import * as React from 'react';
import { useI18n } from '@/providers/i18n-provider';
import {
  Button,
  useToast,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@flowforge/ui';

interface DealDetailsModalProps {
  dealId: string;
  isOpen: boolean;
  onClose: () => void;
}

export function DealDetailsModal({ dealId, isOpen, onClose }: DealDetailsModalProps) {
  const { t } = useI18n();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-2xl max-h-[80vh] overflow-y-auto">
        <CardHeader>
          <CardTitle>{t('crm.deals.detailsTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-[3px] border border-brand-border bg-brand-surface-muted p-4">
            <h3 className="font-semibold text-brand-foreground mb-3">{t('crm.deals.movementHistory')}</h3>
            <p className="text-sm text-brand-muted">{t('crm.deals.noHistory')}</p>
          </div>
        </CardContent>
        <div className="flex justify-end gap-2 p-6 border-t border-brand-border">
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.close')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
