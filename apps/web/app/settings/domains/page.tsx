'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';

import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { PlanGateCard } from '@/components/settings/plan-gate-card';
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Separator,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  useToast,
} from '@flowforge/ui';

const buildAddDomainSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    domain: z
      .string()
      .min(1, t('settings.domains.validation.required'))
      .regex(/^[a-z0-9.-]+$/i, t('settings.domains.validation.format')),
  });

type AddDomainValues = z.infer<ReturnType<typeof buildAddDomainSchema>>;

export default function DomainsSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useI18n();
  const addDomainSchema = React.useMemo(() => buildAddDomainSchema(t), [t]);

  const { data: tenantInfo, isLoading: isLoadingTenant } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantInfo?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === 'ESSENTIAL';

  const {
    data: domains,
    isLoading: isLoadingDomains,
    refetch,
  } = trpc.tenant.getDomains.useQuery(undefined, {
    enabled: !!tenantInfo?.tenant && !isEssentialPlan,
  });

  const addDomain = trpc.tenant.addDomain.useMutation();
  const removeDomain = trpc.tenant.removeDomain.useMutation();

  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [addForm, setAddForm] = React.useState<AddDomainValues>({ domain: '' });
  const [addError, setAddError] = React.useState<string | null>(null);

  const [domainToDelete, setDomainToDelete] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isLoadingTenant && tenantInfo && tenantInfo.userRole !== 'ADMIN') {
      router.replace('/');
    }
  }, [tenantInfo, isLoadingTenant, router]);

  if (isLoadingTenant || !tenantInfo) {
    return <div className="p-4 text-sm text-brand-muted">{t('settings.domains.loading')}</div>;
  }

  if (isEssentialPlan) {
    return (
      <div className="p-4 md:p-6">
        <PlanGateCard className="w-full max-w-2xl" />
      </div>
    );
  }

  if (tenantInfo.userRole !== 'ADMIN') {
    return null;
  }

  const handleAddSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const parsed = addDomainSchema.safeParse(addForm);
    if (!parsed.success) {
      setAddError(parsed.error.issues[0]?.message ?? t('settings.domains.validation.format'));
      return;
    }

    try {
      setAddError(null);
      await addDomain.mutateAsync({ domain: parsed.data.domain });
      setIsAddOpen(false);
      setAddForm({ domain: '' });
      await refetch();

      toast({
        variant: 'success',
        title: t('settings.domains.toasts.addSuccess'),
        description: t('settings.domains.toasts.addDescription'),
      });
    } catch (error) {
      console.error(error);
      toast({
        variant: 'error',
        title: t('settings.domains.toasts.addError'),
        description: t('settings.domains.toasts.addErrorDescription'),
      });
    }
  };

  const handleDelete = async () => {
    if (!domainToDelete) return;

    try {
      await removeDomain.mutateAsync({ id: domainToDelete });
      setDomainToDelete(null);
      await refetch();

      toast({
        variant: 'success',
        title: t('settings.domains.toasts.removeSuccess'),
        description: t('settings.domains.toasts.removeDescription'),
      });
    } catch (error) {
      console.error(error);
      toast({
        variant: 'error',
        title: t('settings.domains.toasts.removeError'),
        description: t('settings.domains.toasts.removeErrorDescription'),
      });
    }
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>{t('settings.domains.title')}</CardTitle>
            <p className="mt-1 text-sm text-brand-muted">
              {t('settings.domains.description')}
            </p>
          </div>

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm">{t('settings.domains.form.submit')}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('settings.domains.form.submit')}</DialogTitle>
              </DialogHeader>
              <form className="space-y-4" onSubmit={handleAddSubmit}>
                <div className="space-y-2">
                  <Label htmlFor="domain">{t('settings.domains.form.domain')}</Label>
                  <Input
                    id="domain"
                    placeholder={t('settings.domains.form.placeholder')}
                    value={addForm.domain}
                    onChange={(e) => setAddForm({ domain: e.target.value })}
                  />
                  {addError ? (
                    <p className="text-xs text-brand-danger">{addError}</p>
                  ) : null}
                  <p className="text-xs text-brand-muted">
                    {t('settings.domains.form.helper')}
                  </p>
                </div>
                <DialogFooter className="justify-end gap-2">
                  <DialogClose asChild>
                    <Button type="button" variant="outline" size="sm">
                      {t('settings.domains.form.cancel')}
                    </Button>
                  </DialogClose>
                  <Button type="submit" size="sm" disabled={addDomain.isPending}>
                    {addDomain.isPending ? t('settings.domains.form.submitting') : t('settings.domains.form.submit')}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>

        <CardContent>
          {isLoadingDomains ? (
            <div className="py-8 text-sm text-brand-muted">{t('settings.domains.loading')}</div>
          ) : !domains || domains.length === 0 ? (
            <div className="py-8 text-sm text-brand-muted">
              {t('settings.domains.empty')}
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-brand-border-subtle">
              <div className="grid grid-cols-[2fr,2fr,auto] bg-brand-surface-muted px-4 py-2 text-xs font-medium text-brand-muted">
                <span>{t('settings.domains.table.domain')}</span>
                <span>{t('settings.domains.table.createdAt')}</span>
                <span className="text-right">{t('settings.domains.table.actions')}</span>
              </div>
              <Separator />
              <div className="divide-y divide-brand-border-subtle bg-brand-surface">
                {domains.map((d) => (
                  <div
                    key={d.id}
                    className="grid grid-cols-[2fr,2fr,auto] items-center px-4 py-2 text-sm text-brand-foreground"
                  >
                    <span>{d.domain}</span>
                    <span className="text-xs text-brand-muted">
                      {new Date(d.createdAt).toLocaleString()}
                    </span>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDomainToDelete(d.id)}
                      >
                        {t('common.actions.delete')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="justify-end text-xs text-brand-muted">
          {t('settings.domains.footer')}
        </CardFooter>
      </Card>

      <Dialog open={!!domainToDelete} onOpenChange={(open) => !open && setDomainToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.domains.delete.title')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-brand-muted">
            {t('settings.domains.delete.description')}
          </p>
          <DialogFooter className="justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm">
                {t('settings.domains.form.cancel')}
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={removeDomain.isPending}
            >
              {removeDomain.isPending ? t('settings.domains.delete.submitting') : t('settings.domains.delete.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
