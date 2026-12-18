'use client';

import { Label } from '@flowforge/ui';
import { trpc } from '@/lib/trpc';
import type { ConfigField } from '@/lib/workflow-builder/types';

interface DynamicSelectFieldProps {
  field: ConfigField;
  value: string;
  onChange: (value: string) => void;
}

export function DynamicSelectField({ field, value, onChange }: DynamicSelectFieldProps) {
  const labelKey = field.labelField || 'name';
  const valueKey = field.valueField || 'id';

  const servicesList = trpc.services.list.useQuery(undefined, {
    enabled: field.dataSource === 'services.list',
  });
  const calendarResources = trpc.calendar.listResources.useQuery(undefined, {
    enabled: field.dataSource === 'calendar.listResources',
  });

  const dataMap: Record<string, { data: any; isLoading: boolean }> = {
    'services.list': servicesList,
    'calendar.listResources': calendarResources,
  };

  const result = field.dataSource ? dataMap[field.dataSource] : null;
  const rawData = result?.data;
  const isLoading = result?.isLoading || false;

  const items = Array.isArray(rawData) ? rawData : [];
  const options = items.map((item: any) => ({
    label: item[labelKey] || item.name || item.id,
    value: String(item[valueKey] || item.id),
  }));

  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>
        {field.label}
        {field.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {isLoading ? (
        <div className="text-xs text-brand-muted py-2">Loading...</div>
      ) : options.length === 0 ? (
        <div className="text-xs text-yellow-600 py-2">
          {field.emptyMessage || 'No options available'}
        </div>
      ) : (
        <select
          id={field.name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
          className="w-full px-3 py-2 border border-brand-border rounded-md bg-brand-surface text-brand-foreground focus:outline-none focus:ring-2 focus:ring-brand-primary"
        >
          <option value="">Select...</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
