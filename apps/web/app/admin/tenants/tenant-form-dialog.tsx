'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import { X } from 'lucide-react';

interface TenantFormDialogProps {
  isOpen: boolean;
  tenant?: {
    id: string;
    name: string;
    slug: string;
    domain: string | null;
    plan: string;
    language: string;
  } | null;
  onClose: () => void;
  onSubmit: (data: any) => void;
  isSubmitting: boolean;
}

const tenantFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/i, 'Slug must contain only letters, numbers or hyphen')
    .min(3, 'Slug must be at least 3 characters')
    .max(40),
  domain: z
    .string()
    .trim()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, 'Invalid domain format')
    .toLowerCase()
    .optional()
    .or(z.literal('')),
  plan: z.enum(['ESSENTIAL', 'PRO', 'ENTERPRISE']),
  language: z.enum(['en', 'pt', 'es']),
});

type TenantFormData = z.infer<typeof tenantFormSchema>;

function slugifyTenantName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function TenantFormDialog({
  isOpen,
  tenant,
  onClose,
  onSubmit,
  isSubmitting,
}: TenantFormDialogProps) {
  const { t } = useI18n();
  const [formData, setFormData] = useState<TenantFormData>({
    name: '',
    slug: '',
    domain: '',
    plan: 'ESSENTIAL',
    language: 'en',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  useEffect(() => {
    if (tenant) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setFormData({
        name: tenant.name,
        slug: tenant.slug,
        domain: tenant.domain || '',
        plan: tenant.plan as any,
        language: (tenant.language || 'en') as 'en' | 'pt' | 'es',
      });
    } else {
      setFormData({
        name: '',
        slug: '',
        domain: '',
        plan: 'ESSENTIAL',
        language: 'en',
      });
    }
    setErrors({});
    setSlugManuallyEdited(Boolean(tenant?.slug));
  }, [tenant, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const validated = tenantFormSchema.parse(formData);
      const payload = {
        ...validated,
        domain: validated.domain || undefined,
      };
      onSubmit(payload);
    } catch (error: any) {
      const newErrors: Record<string, string> = {};
      const issues = error instanceof z.ZodError ? error.issues : error?.issues;
      if (Array.isArray(issues)) {
        issues.forEach((err: any) => {
          newErrors[err.path[0]] = err.message;
        });
      }
      setErrors(newErrors);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-brand-surface/80 backdrop-blur-sm flex items-center justify-center">
      <div className="bg-brand-surface border border-brand-border rounded-[3px] shadow-lg w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-brand-border">
          <h2 className="text-lg font-semibold text-brand-foreground">
            {tenant ? t('admin.tenants.form.submitUpdate') : t('admin.tenants.form.submitCreate')}
          </h2>
          <button
            onClick={onClose}
            className="text-brand-muted hover:text-brand-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t('admin.tenants.form.name')}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => {
                const nextName = e.target.value;
                setFormData((current) => ({
                  ...current,
                  name: nextName,
                  slug: slugManuallyEdited ? current.slug : slugifyTenantName(nextName),
                }));
              }}
              placeholder={t('admin.tenants.form.placeholders.name')}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
            {errors.name && <p className="text-xs text-brand-danger mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t('admin.tenants.form.slug')}
            </label>
            <input
              type="text"
              value={formData.slug}
              onChange={(e) => {
                setSlugManuallyEdited(true);
                setFormData({ ...formData, slug: e.target.value });
              }}
              placeholder={t('admin.tenants.form.placeholders.slug')}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
            {errors.slug && <p className="text-xs text-brand-danger mt-1">{errors.slug}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t('admin.tenants.form.domain')}
            </label>
            <input
              type="text"
              value={formData.domain}
              onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
              placeholder={t('admin.tenants.form.placeholders.domain')}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
            {errors.domain && <p className="text-xs text-brand-danger mt-1">{errors.domain}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t('admin.tenants.form.plan')}
            </label>
            <select
              value={formData.plan}
              onChange={(e) => setFormData({ ...formData, plan: e.target.value as any })}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="ESSENTIAL">{t('admin.tenants.planLabels.ESSENTIAL')}</option>
              <option value="PRO">{t('admin.tenants.planLabels.PRO')}</option>
              <option value="ENTERPRISE">{t('admin.tenants.planLabels.ENTERPRISE')}</option>
            </select>
            {errors.plan && <p className="text-xs text-brand-danger mt-1">{errors.plan}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t('admin.tenants.form.language')}
            </label>
            <select
              value={formData.language}
              onChange={(e) => setFormData({ ...formData, language: e.target.value as any })}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="en">{t('admin.tenants.languageLabels.en')}</option>
              <option value="pt">{t('admin.tenants.languageLabels.pt')}</option>
              <option value="es">{t('admin.tenants.languageLabels.es')}</option>
            </select>
            {errors.language && <p className="text-xs text-brand-danger mt-1">{errors.language}</p>}
          </div>

          <div className="flex gap-3 justify-end pt-4 border-t border-brand-border">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t('common.actions.saving') : (tenant ? t('admin.tenants.form.submitUpdate') : t('admin.tenants.form.submitCreate'))}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
