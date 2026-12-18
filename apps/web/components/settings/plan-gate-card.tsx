'use client';

import Link from 'next/link';

import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button } from '@flowforge/ui';

import { useI18n } from '@/providers/i18n-provider';

interface PlanGateCardProps {
  className?: string;
}

export function PlanGateCard({ className }: PlanGateCardProps) {
  const { t } = useI18n();

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{t('settings.planGate.unavailableTitle')}</CardTitle>
        <CardDescription>{t('settings.planGate.unavailableDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link href="/settings">{t('settings.planGate.backCta')}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
