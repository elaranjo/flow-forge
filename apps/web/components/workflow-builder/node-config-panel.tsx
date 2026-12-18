'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { Button, Input, Label, Textarea } from '@flowforge/ui';
import type { WorkflowNode } from '@/lib/workflow-builder/types';
import { getNodeDefinition } from '@/lib/workflow-builder/node-definitions';
import { DynamicSelectField } from './dynamic-select-field';
import { useI18n } from '@/providers/i18n-provider';

interface NodeConfigPanelProps {
  node: WorkflowNode | null;
  onClose: () => void;
  onUpdate: (nodeId: string, config: Record<string, any>) => void;
}

export function NodeConfigPanel({ node, onClose, onUpdate }: NodeConfigPanelProps) {
  const { t } = useI18n();
  const [config, setConfig] = useState<Record<string, any>>(() =>
    node ? (node.data.config || {}) : {}
  );

  if (!node) return null;

  const nodeDefinition = getNodeDefinition(node.data.type);
  if (!nodeDefinition) return null;

  const handleFieldChange = (fieldName: string, value: any) => {
    setConfig((prev) => ({
      ...prev,
      [fieldName]: value,
    }));
  };

  const handleSave = () => {
    onUpdate(node.id, config);
    onClose();
  };

  const renderField = (field: any) => {
    const value = config[field.name] || field.defaultValue || '';

    switch (field.type) {
      case 'text':
        return (
          <div key={field.name} className="space-y-2">
            <Label htmlFor={field.name}>
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </Label>
            <Input
              id={field.name}
              value={value}
              onChange={(e) => handleFieldChange(field.name, e.target.value)}
              placeholder={field.placeholder}
              required={field.required}
            />
          </div>
        );

      case 'number':
        return (
          <div key={field.name} className="space-y-2">
            <Label htmlFor={field.name}>
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </Label>
            <Input
              id={field.name}
              type="number"
              value={value}
              onChange={(e) => handleFieldChange(field.name, Number(e.target.value))}
              placeholder={field.placeholder}
              required={field.required}
            />
          </div>
        );

      case 'textarea':
        return (
          <div key={field.name} className="space-y-2">
            <Label htmlFor={field.name}>
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </Label>
            <Textarea
              id={field.name}
              value={value}
              onChange={(e) => handleFieldChange(field.name, e.target.value)}
              placeholder={field.placeholder}
              required={field.required}
              rows={4}
            />
          </div>
        );

      case 'select':
        return (
          <div key={field.name} className="space-y-2">
            <Label htmlFor={field.name}>
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </Label>
            <select
              id={field.name}
              value={value}
              onChange={(e) => handleFieldChange(field.name, e.target.value)}
              required={field.required}
              className="w-full px-3 py-2 border border-brand-border rounded-md bg-brand-surface text-brand-foreground focus:outline-none focus:ring-2 focus:ring-brand-primary"
            >
              <option value="">{field.placeholder || t('legacy.workflows.builder.select')}</option>
              {field.options?.map((option: any) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        );

      case 'boolean':
        return (
          <div key={field.name} className="flex items-center space-x-2">
            <input
              type="checkbox"
              id={field.name}
              checked={value}
              onChange={(e) => handleFieldChange(field.name, e.target.checked)}
              className="rounded border-brand-border"
            />
            <Label htmlFor={field.name}>{field.label}</Label>
          </div>
        );

      case 'json':
        return (
          <div key={field.name} className="space-y-2">
            <Label htmlFor={field.name}>
              {field.label}
              {field.required && <span className="text-red-500 ml-1">*</span>}
            </Label>
            <Textarea
              id={field.name}
              value={typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
              onChange={(e) => {
                try {
                  const parsed = JSON.parse(e.target.value);
                  handleFieldChange(field.name, parsed);
                } catch {
                  handleFieldChange(field.name, e.target.value);
                }
              }}
              placeholder={field.placeholder}
              required={field.required}
              rows={6}
              className="font-mono text-xs"
            />
            <p className="text-xs text-brand-muted">{t('legacy.workflows.builder.enterValidJson')}</p>
          </div>
        );

      case 'dynamic-select':
        return (
          <DynamicSelectField
            key={field.name}
            field={field}
            value={config[field.name] || ''}
            onChange={(val) => handleFieldChange(field.name, val)}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="w-96 border-l border-brand-border bg-brand-surface flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-brand-border">
        <div>
          <h3 className="text-lg font-semibold text-brand-foreground">
            {nodeDefinition.label}
          </h3>
          <p className="text-sm text-brand-muted">{nodeDefinition.description}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Configuration Form */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {nodeDefinition.configSchema && nodeDefinition.configSchema.length > 0 ? (
          nodeDefinition.configSchema.map((field) => renderField(field))
        ) : (
          <div className="text-center py-8">
            <p className="text-sm text-brand-muted">{t('legacy.workflows.builder.noConfigNeeded')}</p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-brand-border flex gap-2">
        <Button variant="outline" onClick={onClose} className="flex-1">
          {t('common.actions.cancel')}
        </Button>
        <Button onClick={handleSave} className="flex-1">
          {t('common.actions.save')}
        </Button>
      </div>
    </div>
  );
}
