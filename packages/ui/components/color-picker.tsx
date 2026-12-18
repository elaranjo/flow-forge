'use client';

import { useId, useMemo, type ChangeEvent, type FocusEvent } from 'react';

import { cn } from '../lib/utils';
import { Input } from './input';

function normalizeHex(value: string): string {
  if (!value) return '#000000';
  const withHash = value.startsWith('#') ? value : `#${value}`;
  const hex = withHash.slice(1).replace(/[^0-9A-Fa-f]/g, '');
  if (hex.length === 3 || hex.length === 6) {
    return `#${hex.toLowerCase()}`;
  }
  if (hex.length > 6) {
    return `#${hex.slice(0, 6).toLowerCase()}`;
  }
  return `#${hex.padEnd(6, '0').toLowerCase()}`;
}

function isValidHex(value: string) {
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(value);
}

export interface ColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  showTextInput?: boolean;
  label?: string;
  helperText?: string;
}

export function ColorPicker({
  value,
  onChange,
  id,
  name,
  disabled,
  className,
  showTextInput = true,
  label,
  helperText,
}: ColorPickerProps) {
  const inputId = useId();
  const colorValue = useMemo(() => normalizeHex(value || '#000000'), [value]);

  const resolvedId = id ?? inputId;
  const descriptionId = helperText ? `${resolvedId}-description` : undefined;

  const handleChange = (next: string) => {
    const normalized = normalizeHex(next);
    if (isValidHex(normalized)) {
      onChange(normalized);
    }
  };

  return (
    <div className={cn('flex w-full flex-col gap-1', className)}>
      {label ? (
        <div className="text-sm font-medium text-brand-foreground-strong">{label}</div>
      ) : null}

      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={label ?? 'Selecionar cor'}
          aria-describedby={descriptionId}
          disabled={disabled}
          onClick={() => {
            const colorInput = document.getElementById(`${resolvedId}-picker`);
            if (colorInput instanceof HTMLInputElement) {
              colorInput.showPicker?.();
              colorInput.focus();
            }
          }}
          className={cn(
            'h-10 w-10 flex-shrink-0 rounded-[3px] border border-brand-border shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-surface disabled:cursor-not-allowed disabled:opacity-50',
            disabled && 'cursor-not-allowed opacity-60',
          )}
          style={{ backgroundColor: colorValue }}
        />

        <input
          id={`${resolvedId}-picker`}
          type="color"
          name={name}
          value={colorValue}
          disabled={disabled}
          onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event.target.value)}
          className="sr-only"
        />

        {showTextInput ? (
          <Input
            id={resolvedId}
            name={name}
            value={colorValue}
            disabled={disabled}
            aria-describedby={descriptionId}
            onChange={(event: ChangeEvent<HTMLInputElement>) => handleChange(event.target.value)}
            onBlur={(event: FocusEvent<HTMLInputElement>) => {
              const normalized = normalizeHex(event.target.value);
              onChange(normalized);
            }}
            className="max-w-[140px]"
          />
        ) : null}
      </div>

      {helperText ? (
        <p id={descriptionId} className="text-xs text-brand-muted">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
