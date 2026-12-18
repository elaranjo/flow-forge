'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { trpc } from '@/lib/trpc';
import { applyBrandingTheme, buildBrandingCssVariables } from '@/lib/branding';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Input,
  Textarea,
  ColorPicker,
  Button,
  useToast,
} from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import { PlanGateCard } from '@/components/settings/plan-gate-card';
import { WeeklySchedule, type WeeklyScheduleDay } from '@/components/settings/weekly-schedule';

const buildBrandingFormSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t('settings.branding.validation.nameRequired')),
    logoUrl: z
      .string()
      .url(t('settings.branding.validation.urlInvalid'))
      .nullable()
      .optional()
      .or(z.literal('')),
    primary: z.string().min(1),
    secondary: z.string().min(1),
    accent: z.string().min(1),
    success: z.string().min(1),
    warning: z.string().min(1),
    danger: z.string().min(1),
    surface: z.string().min(1),
    surfaceMuted: z.string().min(1),
    border: z.string().min(1),
    borderSubtle: z.string().min(1),
    botName: z.string().trim().max(80).optional().or(z.literal('')),
    botTemperament: z.string().trim().max(200).optional().or(z.literal('')),
    botTone: z.string().trim().max(200).optional().or(z.literal('')),
    companyOverview: z.string().trim().max(1500).optional().or(z.literal('')),
    defaultLanguage: z.enum(['pt', 'en']).optional(),
  });

type BrandingFormValues = z.infer<ReturnType<typeof buildBrandingFormSchema>>;

const COLOR_KEYS: Array<{
  key: keyof BrandingFormValues;
  labelKey: string;
  helperKey: string;
}> = [
  {
    key: 'primary',
    labelKey: 'settings.branding.colors.primary.label',
    helperKey: 'settings.branding.colors.primary.description',
  },
  {
    key: 'secondary',
    labelKey: 'settings.branding.colors.secondary.label',
    helperKey: 'settings.branding.colors.secondary.description',
  },
  {
    key: 'accent',
    labelKey: 'settings.branding.colors.accent.label',
    helperKey: 'settings.branding.colors.accent.description',
  },
  {
    key: 'success',
    labelKey: 'settings.branding.colors.success.label',
    helperKey: 'settings.branding.colors.success.description',
  },
  {
    key: 'warning',
    labelKey: 'settings.branding.colors.warning.label',
    helperKey: 'settings.branding.colors.warning.description',
  },
  {
    key: 'danger',
    labelKey: 'settings.branding.colors.danger.label',
    helperKey: 'settings.branding.colors.danger.description',
  },
  {
    key: 'surface',
    labelKey: 'settings.branding.colors.surface.label',
    helperKey: 'settings.branding.colors.surface.description',
  },
  {
    key: 'surfaceMuted',
    labelKey: 'settings.branding.colors.surfaceMuted.label',
    helperKey: 'settings.branding.colors.surfaceMuted.description',
  },
  {
    key: 'border',
    labelKey: 'settings.branding.colors.border.label',
    helperKey: 'settings.branding.colors.border.description',
  },
  {
    key: 'borderSubtle',
    labelKey: 'settings.branding.colors.borderSubtle.label',
    helperKey: 'settings.branding.colors.borderSubtle.description',
  },
];

const DEFAULT_COLORS: Partial<BrandingFormValues> = {
  primary: '#4F46E5',
  secondary: '#6366F1',
  accent: '#EC4899',
  success: '#22C55E',
  warning: '#FACC15',
  danger: '#EF4444',
  surface: '#FFFFFF',
  surfaceMuted: '#F3F4F6',
  border: '#E5E7EB',
  borderSubtle: '#E5E7EB',
};

const createDefaultSchedule = (): WeeklyScheduleDay[] =>
  Array.from({ length: 7 }, (_, index) => ({
    dayOfWeek: index,
    active: false,
    intervals: [],
  }));

export default function BrandingSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useI18n();
  const appInitial = React.useMemo(
    () => t('common.appName').charAt(0).toUpperCase(),
    [t],
  );

  const [businessHours, setBusinessHours] = React.useState<WeeklyScheduleDay[]>(createDefaultSchedule());

  const { data, isLoading } = trpc.tenant.getTenant.useQuery();
  const updateBranding = trpc.tenant.updateBranding.useMutation();
  const tenantPlan = data?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === 'ESSENTIAL';
  const brandingSchema = React.useMemo(() => buildBrandingFormSchema(t), [t]);

  const initialValues = React.useMemo<BrandingFormValues | null>(() => {
    if (!data?.tenant) return null;

    const theme = (data.tenant.theme as Record<string, string> | null) ?? {};

    return {
      name: data.tenant.name,
      logoUrl: data.tenant.logoUrl ?? '',
      primary: theme.primary ?? DEFAULT_COLORS.primary!,
      secondary: theme.secondary ?? DEFAULT_COLORS.secondary!,
      accent: theme.accent ?? DEFAULT_COLORS.accent!,
      success: theme.success ?? DEFAULT_COLORS.success!,
      warning: theme.warning ?? DEFAULT_COLORS.warning!,
      danger: theme.danger ?? DEFAULT_COLORS.danger!,
      surface: theme.surface ?? DEFAULT_COLORS.surface!,
      surfaceMuted: theme.surfaceMuted ?? DEFAULT_COLORS.surfaceMuted!,
      border: theme.border ?? DEFAULT_COLORS.border!,
      borderSubtle: theme.borderSubtle ?? DEFAULT_COLORS.borderSubtle!,
      botName: data.tenant.botName ?? '',
      botTemperament: data.tenant.botTemperament ?? '',
      botTone: data.tenant.botTone ?? '',
      companyOverview: data.tenant.companyOverview ?? '',
      defaultLanguage: (data.tenant.language as 'pt' | 'en') ?? 'pt',
    };
  }, [data]);

  // Load business hours from tenant data
  React.useEffect(() => {
    if (data?.tenant?.businessHours) {
      try {
        const savedHours = JSON.parse(JSON.stringify(data.tenant.businessHours)) as WeeklyScheduleDay[];
        // Merge saved hours with default schedule to ensure all 7 days are present
        const fullSchedule = createDefaultSchedule().map((defaultDay) => {
          const savedDay = savedHours.find((h) => h.dayOfWeek === defaultDay.dayOfWeek);
          return savedDay || defaultDay;
        });
        setBusinessHours(fullSchedule);
      } catch {
        setBusinessHours(createDefaultSchedule());
      }
    }
  }, [data]);

  // Initialize form hook at the top level (before any conditional returns)
  const methods = useForm<BrandingFormValues>({
    defaultValues: initialValues || {
      name: '',
      logoUrl: '',
      ...DEFAULT_COLORS,
      botName: '',
      botTemperament: '',
      botTone: '',
      companyOverview: '',
    },
    resolver: zodResolver(brandingSchema),
  });

  // All hooks must be called before any conditional returns
  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form watch() is required for form state
  const watchValues = methods.watch();

  React.useEffect(() => {
    if (!data?.tenant) return;
    const theme = (data.tenant.theme as Record<string, string> | null) ?? {};
    applyBrandingTheme(theme);
  }, [data]);

  React.useEffect(() => {
    if (initialValues) {
      methods.reset(initialValues);
    }
  }, [initialValues, methods]);

  React.useEffect(() => {
    if (!isLoading && data && data.userRole !== 'ADMIN' && data.userRole !== 'ROOT') {
      router.replace('/');
    }
  }, [data, isLoading, router]);

  const previewVars = React.useMemo(() => {
    const theme = {
      primary: watchValues.primary,
      secondary: watchValues.secondary,
      accent: watchValues.accent,
      success: watchValues.success,
      warning: watchValues.warning,
      danger: watchValues.danger,
      surface: watchValues.surface,
      surfaceMuted: watchValues.surfaceMuted,
      border: watchValues.border,
      borderSubtle: watchValues.borderSubtle,
    } as Record<string, string>;

    return buildBrandingCssVariables(theme);
  }, [
    watchValues.primary,
    watchValues.secondary,
    watchValues.accent,
    watchValues.success,
    watchValues.warning,
    watchValues.danger,
    watchValues.surface,
    watchValues.surfaceMuted,
    watchValues.border,
    watchValues.borderSubtle,
  ]);

  if (isLoading || !initialValues) {
    return <div className="p-4 text-sm text-brand-muted">{t('settings.branding.loading')}</div>;
  }

  if (isEssentialPlan) {
    return (
      <div className="p-4 md:p-6">
        <PlanGateCard className="w-full max-w-2xl" />
      </div>
    );
  }

  if (data?.userRole !== 'ADMIN' && data?.userRole !== 'ROOT') {
    return null;
  }

  const handleSubmit = async (values: BrandingFormValues) => {
    const theme = {
      primary: values.primary,
      secondary: values.secondary,
      accent: values.accent,
      success: values.success,
      warning: values.warning,
      danger: values.danger,
      surface: values.surface,
      surfaceMuted: values.surfaceMuted,
      border: values.border,
      borderSubtle: values.borderSubtle,
    } as Record<string, string>;

    try {
      await updateBranding.mutateAsync({
        name: values.name,
        logoUrl: values.logoUrl || null,
        theme,
        botName: values.botName?.trim() || null,
        botTemperament: values.botTemperament?.trim() || null,
        botTone: values.botTone?.trim() || null,
        companyOverview: values.companyOverview?.trim() || null,
        defaultLanguage: values.defaultLanguage || 'pt',
        businessHours: businessHours,
      });

      applyBrandingTheme(theme);

      toast({
        variant: 'success',
        title: t('settings.branding.toasts.successTitle'),
        description: t('settings.branding.toasts.successDescription'),
      });
    } catch (error) {
      console.error(error);
      toast({
        variant: 'error',
        title: t('settings.branding.toasts.errorTitle'),
        description: t('settings.branding.toasts.errorDescription'),
      });
    }
  };

  const handleReset = () => {
    methods.reset({
      ...initialValues,
      ...DEFAULT_COLORS,
    });
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.branding.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={methods.handleSubmit(handleSubmit)}>
            <div className="grid gap-6 md:grid-cols-[2fr,3fr]">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">{t('settings.branding.fields.tenantName')}</Label>
                  <Input id="name" {...methods.register('name')} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="logoUrl">{t('settings.branding.fields.logoUrl')}</Label>
                  <Input
                    id="logoUrl"
                    placeholder={t('settings.branding.fields.logoUrlPlaceholder')}
                    {...methods.register('logoUrl')}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-brand-foreground">
                      {t('settings.branding.fields.colors')}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleReset}
                    >
                      {t('settings.branding.actions.reset')}
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {COLOR_KEYS.map(({ key, labelKey, helperKey }) => (
                      <ColorPicker
                        key={key}
                        label={t(labelKey)}
                        helperText={t(helperKey)}
                        value={watchValues[key] as string}
                        onChange={(value) => methods.setValue(key, value as any)}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div
                  className="rounded-lg border border-brand-border-subtle bg-brand-surface p-4 transition-all"
                  style={previewVars as React.CSSProperties}
                >
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-primary text-sm font-semibold text-brand-on-primary">
                      {watchValues.name?.charAt(0).toUpperCase() ?? appInitial}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-brand-foreground-strong">
                        {watchValues.name}
                      </div>
                      <div className="text-xs text-brand-muted">
                        {t('settings.branding.preview.subtitle')}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md bg-brand-surface-muted p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-medium text-brand-muted">
                        {t('settings.branding.preview.primary')}
                      </span>
                      <Button size="sm">{t('crm.deals.create.trigger')}</Button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-[2px] bg-brand-secondary px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-on-secondary">
                        {t('settings.branding.preview.secondary')}
                      </span>
                      <span className="rounded-[2px] bg-brand-accent px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-on-accent">
                        {t('settings.branding.preview.accent')}
                      </span>
                      <span className="rounded-[2px] bg-brand-success px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-on-success">
                        {t('settings.branding.preview.success')}
                      </span>
                      <span className="rounded-[2px] bg-brand-warning px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-on-warning">
                        {t('settings.branding.preview.warning')}
                      </span>
                      <span className="rounded-[2px] bg-brand-danger px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-on-danger">
                        {t('settings.branding.preview.danger')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="md:col-span-2 mt-8 space-y-5 border-t border-brand-border-subtle pt-6">
                <div>
                  <h3 className="text-base font-semibold text-brand-foreground">
                    {t('settings.branding.bot.title')}
                  </h3>
                  <p className="text-sm text-brand-muted">
                    {t('settings.branding.bot.description')}
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="botName">{t('settings.branding.bot.fields.name')}</Label>
                    <Input
                      id="botName"
                      {...methods.register('botName')}
                      placeholder={t('legacy.settings.branding.bot.placeholders.name')}
                    />
                    <p className="text-xs text-brand-muted">
                      {t('settings.branding.bot.fields.nameHelper')}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="botTemperament">{t('settings.branding.bot.fields.temperament')}</Label>
                    <Textarea
                      id="botTemperament"
                      rows={3}
                      placeholder={t('legacy.settings.branding.bot.placeholders.temperament')}
                      {...methods.register('botTemperament')}
                    />
                    <p className="text-xs text-brand-muted">
                      {t('settings.branding.bot.fields.temperamentHelper')}
                    </p>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="botTone">{t('settings.branding.bot.fields.tone')}</Label>
                    <Textarea
                      id="botTone"
                      rows={3}
                      placeholder={t('legacy.settings.branding.bot.placeholders.tone')}
                      {...methods.register('botTone')}
                    />
                    <p className="text-xs text-brand-muted">
                      {t('settings.branding.bot.fields.toneHelper')}
                    </p>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="companyOverview">
                      {t('settings.branding.bot.fields.overview')}
                    </Label>
                    <Textarea
                      id="companyOverview"
                      rows={5}
                      placeholder={t('settings.branding.bot.fields.overviewHelper')}
                      {...methods.register('companyOverview')}
                    />
                    <p className="text-xs text-brand-muted">
                      {t('settings.branding.bot.fields.overviewHelper')}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="defaultLanguage">
                      {t('settings.branding.bot.fields.defaultLanguage')}
                    </Label>
                    <select
                      id="defaultLanguage"
                      className="flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
                      {...methods.register('defaultLanguage')}
                    >
                      <option value="pt">{t('legacy.settings.branding.bot.languageOptions.pt')}</option>
                      <option value="en">{t('legacy.settings.branding.bot.languageOptions.en')}</option>
                    </select>
                    <p className="text-xs text-brand-muted">
                      {t('settings.branding.bot.fields.defaultLanguageHelper')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2 mt-8 space-y-5 border-t border-brand-border-subtle pt-6">
                <div>
                  <h3 className="text-base font-semibold text-brand-foreground">
                    {t('settings.branding.businessHours.title')}
                  </h3>
                  <p className="text-sm text-brand-muted">
                    {t('settings.branding.businessHours.description')}
                  </p>
                </div>
                <WeeklySchedule
                  schedule={businessHours}
                  onToggleDayActive={(dayIndex) => {
                    setBusinessHours((prev) =>
                      prev.map((day, index) => {
                        if (index !== dayIndex) return day;
                        const isActivating = !day.active;
                        return {
                          ...day,
                          active: isActivating,
                          intervals:
                            isActivating && day.intervals.length === 0
                              ? [{ start: '09:00', end: '18:00' }]
                              : day.intervals,
                        };
                      })
                    );
                  }}
                  onAddInterval={(dayIndex) => {
                    setBusinessHours((prev) =>
                      prev.map((day, index) => {
                        if (index !== dayIndex) return day;
                        const lastInterval = day.intervals[day.intervals.length - 1];
                        const nextStart = lastInterval ? lastInterval.end : '09:00';
                        return {
                          ...day,
                          intervals: [...day.intervals, { start: nextStart, end: '18:00' }],
                        };
                      })
                    );
                  }}
                  onUpdateInterval={(dayIndex, intervalIndex, field, value) => {
                    setBusinessHours((prev) =>
                      prev.map((day, index) => {
                        if (index !== dayIndex) return day;
                        const intervals = day.intervals.map((interval, idx) =>
                          idx === intervalIndex ? { ...interval, [field]: value } : interval
                        );
                        return { ...day, intervals };
                      })
                    );
                  }}
                  onRemoveInterval={(dayIndex, intervalIndex) => {
                    setBusinessHours((prev) =>
                      prev.map((day, index) => {
                        if (index !== dayIndex) return day;
                        const intervals = day.intervals.filter((_, idx) => idx !== intervalIndex);
                        return { ...day, intervals };
                      })
                    );
                  }}
                  onApplyDefaultSchedule={() => {
                    setBusinessHours((prev) =>
                      prev.map((day) => {
                        const isWeekday = day.dayOfWeek >= 1 && day.dayOfWeek <= 5;
                        return {
                          dayOfWeek: day.dayOfWeek,
                          active: isWeekday,
                          intervals: isWeekday ? [{ start: '09:00', end: '18:00' }] : [],
                        };
                      })
                    );
                  }}
                  onClearAllDays={() => {
                    setBusinessHours((prev) =>
                      prev.map((day) => ({
                        dayOfWeek: day.dayOfWeek,
                        active: false,
                        intervals: [],
                      }))
                    );
                  }}
                  onCopyDayToWeekdays={(sourceDayIndex) => {
                    const sourceIntervals = businessHours[sourceDayIndex]?.intervals ?? [{ start: '09:00', end: '18:00' }];
                    setBusinessHours((prev) =>
                      prev.map((day) => {
                        if (day.dayOfWeek >= 1 && day.dayOfWeek <= 5) {
                          return {
                            ...day,
                            active: true,
                            intervals: JSON.parse(JSON.stringify(sourceIntervals)),
                          };
                        }
                        return day;
                      })
                    );
                  }}
                  onCopyDayToAll={(sourceDayIndex) => {
                    const sourceIntervals = businessHours[sourceDayIndex]?.intervals ?? [{ start: '09:00', end: '18:00' }];
                    setBusinessHours((prev) =>
                      prev.map((day) => ({
                        ...day,
                        active: true,
                        intervals: JSON.parse(JSON.stringify(sourceIntervals)),
                      }))
                    );
                  }}
                  disabled={updateBranding.isPending}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <Button type="submit" disabled={updateBranding.isPending}>
                {updateBranding.isPending
                  ? t('settings.branding.actions.saving')
                  : t('settings.branding.actions.save')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
