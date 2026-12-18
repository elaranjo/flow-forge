'use client';

import { useMemo } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import { Button, Input, Switch } from '@flowforge/ui';
import { Plus, Trash2, Copy, Zap, Clock, ShieldAlert } from 'lucide-react';

export interface WeeklyScheduleInterval {
  id?: string;
  start: string;
  end: string;
}

export interface WeeklyScheduleDay {
  dayOfWeek: number;
  active: boolean;
  intervals: WeeklyScheduleInterval[];
}

export interface WeeklyScheduleProps {
  schedule: WeeklyScheduleDay[];
  onToggleDayActive: (dayIndex: number) => void;
  onAddInterval: (dayIndex: number) => void;
  onUpdateInterval: (dayIndex: number, intervalIndex: number, field: 'start' | 'end', value: string) => void;
  onRemoveInterval: (dayIndex: number, intervalIndex: number) => void;
  onCopyDayToWeekdays?: (sourceDayIndex: number) => void;
  onCopyDayToAll?: (sourceDayIndex: number) => void;
  onApplyDefaultSchedule?: () => void;
  onClearAllDays?: () => void;
  disabled?: boolean;
  error?: string;
}

export function WeeklySchedule({
  schedule,
  onToggleDayActive,
  onAddInterval,
  onUpdateInterval,
  onRemoveInterval,
  onCopyDayToWeekdays,
  onCopyDayToAll,
  onApplyDefaultSchedule,
  onClearAllDays,
  disabled = false,
  error,
}: WeeklyScheduleProps) {
  const { t, locale } = useI18n();

  const weekdayLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
      weekday: 'long',
    });
    // Base Sunday: Aug 1, 2021
    const baseDate = new Date(2021, 7, 1);
    return Array.from({ length: 7 }, (_, index) => {
      const formatted = formatter.format(new Date(baseDate.getTime() + index * 24 * 60 * 60 * 1000));
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    });
  }, [locale]);

  const weekdayShort = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
      weekday: 'short',
    });
    const baseDate = new Date(2021, 7, 1);
    return Array.from({ length: 7 }, (_, index) => {
      const label = formatter
        .format(new Date(baseDate.getTime() + index * 24 * 60 * 60 * 1000))
        .replace('.', '');
      return label.toUpperCase();
    });
  }, [locale]);

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center gap-2 text-sm text-brand-danger bg-brand-danger-surface p-3 rounded-lg border border-brand-danger/20">
          <ShieldAlert className="h-4 w-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Action Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-brand-surface-muted rounded-xl border border-brand-border-subtle">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-muted">
          <Clock className="h-4 w-4 text-brand-primary" />
          <span>{locale === 'pt' ? 'Atalhos Rápidos' : 'Quick Actions'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onApplyDefaultSchedule && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={onApplyDefaultSchedule}
              className="text-xs font-medium gap-1.5 h-8 bg-brand-surface hover:bg-brand-surface-highlight border-brand-border"
            >
              <Zap className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
              <span>
                {locale === 'pt'
                  ? 'Padrão Comercial (Seg-Sex, 09h às 18h)'
                  : 'Standard Business (Mon-Fri, 9am-6pm)'}
              </span>
            </Button>
          )}

          {onClearAllDays && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onClearAllDays}
              className="text-xs text-brand-muted hover:text-brand-foreground h-8"
            >
              {locale === 'pt' ? 'Fechar Todos' : 'Close All'}
            </Button>
          )}
        </div>
      </div>

      {/* 7 Days List View */}
      <div className="space-y-3">
        {schedule.map((day, dayIndex) => {
          const isWeekend = dayIndex === 0 || dayIndex === 6;

          return (
            <div
              key={day.dayOfWeek}
              className={`rounded-xl border transition-all ${
                day.active
                  ? 'border-brand-border bg-brand-surface shadow-sm ring-1 ring-brand-primary/10'
                  : 'border-brand-border-subtle bg-brand-surface/40 hover:bg-brand-surface/70'
              }`}
            >
              <div className="p-3.5 sm:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Switch, Day Label & Status */}
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={day.active}
                      onCheckedChange={() => onToggleDayActive(dayIndex)}
                      disabled={disabled}
                      aria-label={`Ativar ${weekdayLabels[dayIndex]}`}
                    />

                    <div className="flex items-center gap-2">
                      <span className="w-10 text-xs font-bold px-1.5 py-0.5 rounded bg-brand-surface-muted text-brand-foreground-strong text-center">
                        {weekdayShort[dayIndex]}
                      </span>
                      <span
                        className={`text-sm font-semibold tracking-tight ${
                          day.active ? 'text-brand-foreground' : 'text-brand-muted'
                        }`}
                      >
                        {weekdayLabels[dayIndex]}
                      </span>
                      {isWeekend && (
                        <span className="text-[10px] font-medium text-brand-muted uppercase tracking-wider">
                          ({locale === 'pt' ? 'Fim de semana' : 'Weekend'})
                        </span>
                      )}
                    </div>

                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        day.active
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-brand-surface-muted text-brand-muted'
                      }`}
                    >
                      {day.active
                        ? locale === 'pt'
                          ? 'Aberto'
                          : 'Open'
                        : locale === 'pt'
                          ? 'Fechado'
                          : 'Closed'}
                    </span>
                  </div>

                  {/* Right: Quick replicate tools when active */}
                  {day.active && (
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      {onCopyDayToWeekdays && dayIndex === 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          onClick={() => onCopyDayToWeekdays(dayIndex)}
                          className="text-xs text-brand-muted hover:text-brand-foreground gap-1.5 h-7 px-2"
                          title={locale === 'pt' ? 'Copiar horário da Segunda para Ter-Sex' : 'Copy Monday to Tue-Fri'}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>{locale === 'pt' ? 'Copiar p/ Ter-Sex' : 'Copy to Tue-Fri'}</span>
                        </Button>
                      )}

                      {onCopyDayToAll && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          onClick={() => onCopyDayToAll(dayIndex)}
                          className="text-xs text-brand-muted hover:text-brand-foreground gap-1.5 h-7 px-2"
                          title={locale === 'pt' ? 'Copiar para todos os dias' : 'Copy to all days'}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>{locale === 'pt' ? 'Copiar p/ todos' : 'Copy to all'}</span>
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={() => onAddInterval(dayIndex)}
                        className="text-xs font-medium gap-1 h-7 px-2.5 bg-brand-surface hover:bg-brand-surface-highlight border-brand-border"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{locale === 'pt' ? 'Intervalo' : 'Interval'}</span>
                      </Button>
                    </div>
                  )}
                </div>

                {/* Day Intervals (When Active) */}
                {day.active && (
                  <div className="mt-3.5 pt-3.5 border-t border-brand-border-subtle space-y-2.5">
                    {day.intervals.length === 0 ? (
                      <div className="flex items-center justify-between text-xs text-brand-muted bg-brand-surface-muted/50 p-2.5 rounded-lg">
                        <span>
                          {locale === 'pt'
                            ? 'Nenhum horário definido para este dia.'
                            : 'No hours defined for this day.'}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={disabled}
                          onClick={() => onAddInterval(dayIndex)}
                          className="h-7 text-xs"
                        >
                          <Plus className="h-3 w-3 mr-1" />
                          {locale === 'pt' ? 'Adicionar 09:00 - 18:00' : 'Add 09:00 - 18:00'}
                        </Button>
                      </div>
                    ) : (
                      day.intervals.map((interval, intervalIndex) => (
                        <div
                          key={`${day.dayOfWeek}-${intervalIndex}`}
                          className="flex flex-wrap items-center gap-2 sm:gap-3 bg-brand-surface-muted/30 p-2 rounded-lg border border-brand-border-subtle"
                        >
                          <span className="text-xs text-brand-muted font-medium min-w-[45px]">
                            {day.intervals.length > 1
                              ? `${locale === 'pt' ? 'Turno' : 'Shift'} ${intervalIndex + 1}:`
                              : `${locale === 'pt' ? 'Horário' : 'Hours'}:`}
                          </span>

                          <div className="flex items-center gap-2">
                            <Input
                              type="time"
                              value={interval.start}
                              onChange={(e) =>
                                onUpdateInterval(dayIndex, intervalIndex, 'start', e.target.value)
                              }
                              disabled={disabled}
                              className="h-8 w-[110px] text-xs font-mono bg-brand-surface"
                            />
                            <span className="text-xs text-brand-muted font-medium">
                              {locale === 'pt' ? 'até' : 'to'}
                            </span>
                            <Input
                              type="time"
                              value={interval.end}
                              onChange={(e) =>
                                onUpdateInterval(dayIndex, intervalIndex, 'end', e.target.value)
                              }
                              disabled={disabled}
                              className="h-8 w-[110px] text-xs font-mono bg-brand-surface"
                            />
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={disabled}
                            onClick={() => onRemoveInterval(dayIndex, intervalIndex)}
                            className="h-8 w-8 p-0 text-brand-muted hover:text-brand-danger hover:bg-brand-danger-surface transition-colors ml-auto"
                            title={locale === 'pt' ? 'Remover intervalo' : 'Remove interval'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Day Inactive State */}
                {!day.active && (
                  <div className="mt-2 flex items-center justify-between text-xs text-brand-muted">
                    <span className="italic">
                      {locale === 'pt'
                        ? 'Sem atendimento e agendamentos neste dia.'
                        : 'No service or bookings on this day.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleDayActive(dayIndex)}
                      disabled={disabled}
                      className="text-xs font-medium text-brand-primary hover:underline"
                    >
                      {locale === 'pt' ? 'Abrir neste dia' : 'Open on this day'} &rarr;
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
