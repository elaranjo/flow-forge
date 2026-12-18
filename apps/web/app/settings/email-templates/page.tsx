'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';

import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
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

const buildTemplateSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t('common.validation.required')),
    subject: z.string().min(1, t('common.validation.required')),
    htmlBody: z.string().min(1, t('common.validation.required')),
    variables: z.string().optional(),
  });

type TemplateFormValues = z.infer<ReturnType<typeof buildTemplateSchema>>;

export default function EmailTemplatesSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useI18n();
  const templateSchema = React.useMemo(() => buildTemplateSchema(t), [t]);

  const { data: tenantInfo, isLoading: isLoadingTenant } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantInfo?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === 'ESSENTIAL';

  const {
    data: templates = [],
    isLoading: isLoadingTemplates,
    refetch,
  } = trpc.emailTemplate.list.useQuery(undefined, {
    enabled: !!tenantInfo?.tenant && !isEssentialPlan,
  });

  const createTemplate = trpc.emailTemplate.create.useMutation();
  const updateTemplate = trpc.emailTemplate.update.useMutation();
  const removeTemplate = trpc.emailTemplate.remove.useMutation();

  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [formValues, setFormValues] = React.useState<TemplateFormValues>({
    name: '',
    subject: '',
    htmlBody: '',
    variables: '',
  });
  const [formError, setFormError] = React.useState<string | null>(null);

  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const deleteName = deleteId ? templates.find((t: any) => t.id === deleteId)?.name ?? '' : '';

  React.useEffect(() => {
    if (!isLoadingTenant && tenantInfo && tenantInfo.userRole !== 'ADMIN') {
      router.replace('/');
    }
  }, [tenantInfo, isLoadingTenant, router]);

  const resetForm = () => {
    setEditingId(null);
    setFormValues({ name: '', subject: '', htmlBody: '', variables: '' });
    setFormError(null);
  };

  const openEdit = (template: any) => {
    setEditingId(template.id);
    setFormValues({
      name: template.name,
      subject: template.subject,
      htmlBody: template.htmlBody,
      variables: (template.variables as string[])?.join(', ') ?? '',
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const parsed = templateSchema.safeParse(formValues);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('common.validation.required'));
      return;
    }

    try {
      setFormError(null);
      const vars = parsed.data.variables
        ? parsed.data.variables.split(',').map((v: string) => v.trim()).filter(Boolean)
        : [];

      if (editingId) {
        await updateTemplate.mutateAsync({
          id: editingId,
          name: parsed.data.name,
          subject: parsed.data.subject,
          htmlBody: parsed.data.htmlBody,
          variables: vars,
        });
        toast({
          variant: 'success',
          title: t('settings.emailTemplates.toasts.updated'),
        });
      } else {
        await createTemplate.mutateAsync({
          name: parsed.data.name,
          subject: parsed.data.subject,
          htmlBody: parsed.data.htmlBody,
          variables: vars,
        });
        toast({
          variant: 'success',
          title: t('settings.emailTemplates.toasts.created'),
        });
      }

      setIsFormOpen(false);
      resetForm();
      await refetch();
    } catch (error) {
      console.error(error);
      toast({
        variant: 'error',
        title: editingId ? t('settings.emailTemplates.toasts.updateError') : t('settings.emailTemplates.toasts.createError'),
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    try {
      await removeTemplate.mutateAsync({ id: deleteId });
      setDeleteId(null);
      await refetch();
      toast({
        variant: 'success',
        title: t('settings.emailTemplates.toasts.deleted'),
      });
    } catch (error) {
      console.error(error);
      toast({
        variant: 'error',
        title: t('settings.emailTemplates.toasts.deleteError'),
      });
    }
  };

  if (isLoadingTenant || !tenantInfo) {
    return <div className="p-4 text-sm text-brand-muted">{t('settings.emailTemplates.loading')}</div>;
  }

  if (isEssentialPlan) {
    return (
      <div className="p-4 md:p-6">
        <p className="text-sm text-brand-muted">{t('settings.planGate.unavailableDescription')}</p>
      </div>
    );
  }

  if (tenantInfo.userRole !== 'ADMIN') {
    return null;
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>{t('settings.emailTemplates.title')}</CardTitle>
            <p className="mt-1 text-sm text-brand-muted">
              {t('settings.emailTemplates.description')}
            </p>
          </div>

          <Dialog
            open={isFormOpen}
            onOpenChange={(open) => {
              setIsFormOpen(open);
              if (!open) resetForm();
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm">{t('settings.emailTemplates.buttons.new')}</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  {editingId ? t('settings.emailTemplates.buttons.edit') : t('settings.emailTemplates.buttons.new')}
                </DialogTitle>
              </DialogHeader>
              <form className="space-y-4" onSubmit={handleSubmit}>
                <div className="space-y-2">
                  <Label htmlFor="name">{t('settings.emailTemplates.form.name')}</Label>
                  <Input
                    id="name"
                    placeholder={t('settings.emailTemplates.form.namePlaceholder')}
                    value={formValues.name}
                    onChange={(e) => setFormValues({ ...formValues, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subject">{t('settings.emailTemplates.form.subject')}</Label>
                  <Input
                    id="subject"
                    placeholder={t('settings.emailTemplates.form.subjectPlaceholder')}
                    value={formValues.subject}
                    onChange={(e) => setFormValues({ ...formValues, subject: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="htmlBody">{t('settings.emailTemplates.form.htmlBody')}</Label>
                  <Textarea
                    id="htmlBody"
                    className="min-h-[200px] font-mono text-xs"
                    placeholder={t('settings.emailTemplates.form.htmlBodyPlaceholder')}
                    value={formValues.htmlBody}
                    onChange={(e) => setFormValues({ ...formValues, htmlBody: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="variables">{t('settings.emailTemplates.form.variables')}</Label>
                  <Input
                    id="variables"
                    placeholder={t('settings.emailTemplates.form.variablesPlaceholder')}
                    value={formValues.variables}
                    onChange={(e) => setFormValues({ ...formValues, variables: e.target.value })}
                  />
                  <p className="text-xs text-brand-muted">
                    {t('settings.emailTemplates.form.variablesHelper')}
                  </p>
                </div>
                {formError ? (
                  <p className="text-xs text-brand-danger">{formError}</p>
                ) : null}
                <DialogFooter className="justify-end gap-2">
                  <DialogClose asChild>
                    <Button type="button" variant="outline" size="sm">
                      {t('settings.emailTemplates.buttons.cancel')}
                    </Button>
                  </DialogClose>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={createTemplate.isPending || updateTemplate.isPending}
                  >
                    {(createTemplate.isPending || updateTemplate.isPending)
                      ? t('settings.emailTemplates.buttons.saving')
                      : t('settings.emailTemplates.buttons.save')}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>

        <CardContent>
          {isLoadingTemplates ? (
            <div className="py-8 text-sm text-brand-muted">{t('settings.emailTemplates.loading')}</div>
          ) : templates.length === 0 ? (
            <div className="py-8 text-sm text-brand-muted">
              {t('settings.emailTemplates.empty')}
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-brand-border-subtle">
              <div className="grid grid-cols-[2fr,2fr,1fr,auto] bg-brand-surface-muted px-4 py-2 text-xs font-medium text-brand-muted">
                <span>{t('settings.emailTemplates.table.name')}</span>
                <span>{t('settings.emailTemplates.table.subject')}</span>
                <span>{t('settings.emailTemplates.table.variables')}</span>
                <span className="text-right">{t('settings.emailTemplates.table.actions')}</span>
              </div>
              <Separator />
              <div className="divide-y divide-brand-border-subtle bg-brand-surface">
                {templates.map((template: any) => (
                  <div
                    key={template.id}
                    className="grid grid-cols-[2fr,2fr,1fr,auto] items-center gap-2 px-4 py-2 text-sm text-brand-foreground"
                  >
                    <span className="truncate font-medium">{template.name}</span>
                    <span className="truncate text-xs text-brand-muted">{template.subject}</span>
                    <span className="truncate text-xs text-brand-muted">
                      {(template.variables as string[])?.join(', ') ?? '—'}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(template)}
                      >
                        {t('settings.emailTemplates.buttons.edit')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDeleteId(template.id)}
                      >
                        {t('settings.emailTemplates.buttons.delete')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.emailTemplates.delete.title')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-brand-muted">
            {t('settings.emailTemplates.delete.description', { name: deleteName })}
          </p>
          <DialogFooter className="justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm">
                {t('settings.emailTemplates.buttons.cancel')}
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={removeTemplate.isPending}
            >
              {removeTemplate.isPending
                ? t('settings.emailTemplates.delete.loading')
                : t('settings.emailTemplates.delete.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
