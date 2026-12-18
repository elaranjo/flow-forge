import * as React from 'react';
import { X, Filter } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './button';
import { Input } from './input';
import { Label } from './label';

export interface FilterOption {
  id: string;
  label: string;
  type: 'text' | 'select' | 'date' | 'daterange' | 'number';
  options?: { value: string; label: string }[];
  placeholder?: string;
  min?: number;
  max?: number;
}

export interface FilterValue {
  [key: string]: string | number | string[] | { from?: string; to?: string };
}

export interface FiltersProps {
  options: FilterOption[];
  values: FilterValue;
  onChange: (values: FilterValue) => void;
  onClear?: () => void;
  className?: string;
}

// Select component with brand colors
const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => {
  return (
    <select
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground shadow-sm transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-surface',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});
Select.displayName = 'Select';

export function Filters({ options, values, onChange, onClear, className }: FiltersProps) {
  const [isOpen, setIsOpen] = React.useState(true);

  const activeFiltersCount = Object.keys(values).filter((key) => {
    const value = values[key];
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object') return value.from || value.to;
    return !!value;
  }).length;

  const handleChange = (id: string, value: any) => {
    onChange({
      ...values,
      [id]: value,
    });
  };

  const handleClear = () => {
    onChange({});
    onClear?.();
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Filter Toggle Button */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          className="gap-2"
        >
          <Filter className="w-4 h-4" />
          Filters
          {activeFiltersCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 font-mono text-[11px] bg-brand-primary text-brand-on-primary rounded-[2px] font-medium">
              {activeFiltersCount}
            </span>
          )}
        </Button>

        {activeFiltersCount > 0 && (
          <Button variant="ghost" size="sm" onClick={handleClear} className="gap-2">
            <X className="w-4 h-4" />
            Clear all
          </Button>
        )}
      </div>

      {/* Filter Panel */}
      {isOpen && (
        <div className="p-6 border border-brand-border rounded-[3px] bg-brand-surface shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {options.map((option) => (
              <div key={option.id} className="space-y-2">
                <Label htmlFor={option.id} className="text-brand-foreground-strong">
                  {option.label}
                </Label>

                {option.type === 'text' && (
                  <Input
                    id={option.id}
                    type="text"
                    placeholder={option.placeholder}
                    value={(values[option.id] as string) || ''}
                    onChange={(e) => handleChange(option.id, e.target.value)}
                  />
                )}

                {option.type === 'number' && (
                  <Input
                    id={option.id}
                    type="number"
                    placeholder={option.placeholder}
                    min={option.min}
                    max={option.max}
                    value={(values[option.id] as number) || ''}
                    onChange={(e) => handleChange(option.id, e.target.valueAsNumber)}
                  />
                )}

                {option.type === 'select' && (
                  <Select
                    id={option.id}
                    value={(values[option.id] as string) || ''}
                    onChange={(e) => handleChange(option.id, e.target.value)}
                  >
                    <option value="">All</option>
                    {option.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                )}

                {option.type === 'date' && (
                  <Input
                    id={option.id}
                    type="date"
                    value={(values[option.id] as string) || ''}
                    onChange={(e) => handleChange(option.id, e.target.value)}
                  />
                )}

                {option.type === 'daterange' && (
                  <div className="flex gap-2">
                    <Input
                      type="date"
                      placeholder="From"
                      value={((values[option.id] as any)?.from as string) || ''}
                      onChange={(e) =>
                        handleChange(option.id, {
                          ...(values[option.id] as any),
                          from: e.target.value,
                        })
                      }
                    />
                    <Input
                      type="date"
                      placeholder="To"
                      value={((values[option.id] as any)?.to as string) || ''}
                      onChange={(e) =>
                        handleChange(option.id, {
                          ...(values[option.id] as any),
                          to: e.target.value,
                        })
                      }
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Filters Badges */}
      {activeFiltersCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(values).map(([key, value]) => {
            if (!value) return null;
            if (Array.isArray(value) && value.length === 0) return null;
            if (typeof value === 'object' && !Array.isArray(value) && !value.from && !value.to) return null;

            const option = options.find((opt) => opt.id === key);
            if (!option) return null;

            let displayValue = '';
            if (typeof value === 'string' || typeof value === 'number') {
              displayValue = String(value);
            } else if (typeof value === 'object' && !Array.isArray(value) && ('from' in value || 'to' in value)) {
              displayValue = `${value.from || '...'} - ${value.to || '...'}`;
            }

            return (
              <div
                key={key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] bg-brand-primary/10 text-brand-primary border border-brand-primary/20 rounded-[2px] font-medium"
              >
                <span className="font-semibold">{option.label}:</span>
                <span>{displayValue}</span>
                <button
                  onClick={() => handleChange(key, '')}
                  className="ml-1 hover:bg-brand-primary/20 rounded-[2px] p-0.5 transition-colors"
                  aria-label={`Remove ${option.label} filter`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
