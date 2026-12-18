'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Button,
  Input,
  Label,
  Textarea,
} from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import { PromptEditor } from './prompt-editor';

interface NodeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  node: any;
  onSave: (nodeId: string, updates: any) => void;
  availableVariables?: Record<string, any>;
}

export function NodeEditorModal({ isOpen, onClose, node, onSave, availableVariables = {} }: NodeEditorModalProps) {
  const { t } = useI18n();
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [formData, setFormData] = useState({
    name: node?.data?.label || '',
    description: node?.data?.description || '',
    config: node?.data?.config || {} as any,
  });

  const handleSave = () => {
    onSave(node.id, {
      label: formData.name,
      description: formData.description,
      config: formData.config,
    });
    onClose();
  };

  const updateConfig = (key: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      config: { ...prev.config, [key]: value },
    }));
  };

  const renderConfigFields = () => {
    if (!node) return null;

    const nodeType = node.data?.type || node.type;

    // Render specific forms based on node type
    switch (nodeType) {
      case 'TRIGGER':
      case 'START_EVENT':
        return renderTriggerConfig();
      
      case 'ACTION':
      case 'TASK':
      case 'SERVICE_TASK':
        return renderActionConfig();
      
      case 'CONDITION':
      case 'EXCLUSIVE_GATEWAY':
      case 'INCLUSIVE_GATEWAY':
        return renderConditionConfig();
      
      case 'DELAY':
        return renderDelayConfig();
      
      case 'WEBHOOK':
        return renderWebhookConfig();
      
      case 'EMAIL':
      case 'SEND_TASK':
        return renderEmailConfig();
      
      case 'NOTIFICATION':
        return renderNotificationConfig();
      
      case 'BUSINESS_RULE_TASK':
        return renderBusinessRuleConfig();
      
      case 'DATA_OBJECT':
      case 'DATA_STORE':
        return renderDataConfig();
      
      default:
        return renderGenericConfig();
    }
  };

  const renderTriggerConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="triggerType">{t('workflows.editor.modal.triggerType')}</Label>
        <select
          id="triggerType"
          value={formData.config.triggerType || 'manual'}
          onChange={(e) => updateConfig('triggerType', e.target.value)}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="manual">{t('workflows.editor.modal.options.triggerTypes.manual')}</option>
          <option value="webhook">{t('workflows.editor.modal.options.triggerTypes.webhook')}</option>
          <option value="schedule">{t('workflows.editor.modal.options.triggerTypes.schedule')}</option>
          <option value="event">{t('workflows.editor.modal.options.triggerTypes.event')}</option>
        </select>
      </div>

      {formData.config.triggerType === 'schedule' && (
        <div>
          <Label htmlFor="cronExpression">{t('workflows.editor.modal.cronExpression')}</Label>
          <Input
            id="cronExpression"
            value={formData.config.cronExpression || ''}
            onChange={(e: any) => updateConfig('cronExpression', e.target.value)}
            placeholder="0 0 * * *"
          />
          <p className="text-xs text-gray-500 mt-1">{t('workflows.editor.modal.cronHelper')}</p>
        </div>
      )}

      {formData.config.triggerType === 'webhook' && (
        <div>
          <Label htmlFor="webhookPath">{t('workflows.editor.modal.webhookPath')}</Label>
          <Input
            id="webhookPath"
            value={formData.config.webhookPath || ''}
            onChange={(e: any) => updateConfig('webhookPath', e.target.value)}
            placeholder="/api/webhook/trigger"
          />
        </div>
      )}
    </div>
  );

  const renderActionConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="systemPrompt">{t('workflows.editor.modal.systemPrompt')}</Label>
        <PromptEditor
          value={formData.config.systemPrompt || ''}
          onChange={(value) => updateConfig('systemPrompt', value)}
          placeholder={t('workflows.editor.modal.systemPromptPlaceholder')}
          rows={3}
          availableVariables={availableVariables}
        />
      </div>

      <div>
        <Label htmlFor="userPrompt">{t('workflows.editor.modal.userPrompt')}</Label>
        <PromptEditor
          value={formData.config.userPrompt || ''}
          onChange={(value) => updateConfig('userPrompt', value)}
          placeholder={t('workflows.editor.modal.userPromptPlaceholder')}
          rows={3}
          availableVariables={availableVariables}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="temperature">{t('workflows.editor.modal.temperature')}</Label>
          <Input
            id="temperature"
            type="number"
            min="0"
            max="2"
            step="0.1"
            value={formData.config.temperature || 0.7}
            onChange={(e: any) => updateConfig('temperature', parseFloat(e.target.value))}
          />
        </div>
        <div>
          <Label htmlFor="maxTokens">{t('workflows.editor.modal.maxTokens')}</Label>
          <Input
            id="maxTokens"
            type="number"
            value={formData.config.maxTokens || 1000}
            onChange={(e: any) => updateConfig('maxTokens', parseInt(e.target.value))}
          />
        </div>
      </div>
    </div>
  );

  const renderConditionConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="conditionType">{t('workflows.editor.modal.conditionType')}</Label>
        <select
          id="conditionType"
          value={formData.config.conditionType || 'expression'}
          onChange={(e) => updateConfig('conditionType', e.target.value)}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="expression">{t('workflows.editor.modal.options.conditionTypes.expression')}</option>
          <option value="ai_decision">{t('workflows.editor.modal.options.conditionTypes.ai_decision')}</option>
          <option value="script">{t('workflows.editor.modal.options.conditionTypes.script')}</option>
        </select>
      </div>

      {formData.config.conditionType === 'expression' && (
        <div>
          <Label htmlFor="expression">{t('workflows.editor.modal.expression')}</Label>
          <Input
            id="expression"
            value={formData.config.expression || ''}
            onChange={(e: any) => updateConfig('expression', e.target.value)}
            placeholder="{{value}} > 100"
          />
        </div>
      )}

      {formData.config.conditionType === 'ai_decision' && (
        <div>
          <Label htmlFor="decisionPrompt">{t('workflows.editor.modal.decisionPrompt')}</Label>
          <PromptEditor
            value={formData.config.decisionPrompt || ''}
            onChange={(value) => updateConfig('decisionPrompt', value)}
            placeholder={t('workflows.editor.modal.decisionPromptPlaceholder')}
            rows={4}
            availableVariables={availableVariables}
          />
        </div>
      )}
    </div>
  );

  const renderDelayConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="delayType">{t('workflows.editor.modal.delayType')}</Label>
        <select
          id="delayType"
          value={formData.config.delayType || 'fixed'}
          onChange={(e) => updateConfig('delayType', e.target.value)}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="fixed">{t('workflows.editor.modal.options.delayTypes.fixed')}</option>
          <option value="until">{t('workflows.editor.modal.options.delayTypes.until')}</option>
          <option value="dynamic">{t('workflows.editor.modal.options.delayTypes.dynamic')}</option>
        </select>
      </div>

      {formData.config.delayType === 'fixed' && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="duration">{t('workflows.editor.modal.duration')}</Label>
            <Input
              id="duration"
              type="number"
              value={formData.config.duration || 1}
              onChange={(e: any) => updateConfig('duration', parseInt(e.target.value))}
            />
          </div>
          <div>
            <Label htmlFor="unit">{t('workflows.editor.modal.unit')}</Label>
            <select
              id="unit"
              value={formData.config.unit || 'minutes'}
              onChange={(e) => updateConfig('unit', e.target.value)}
              className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="seconds">{t('workflows.editor.modal.options.delayUnits.seconds')}</option>
              <option value="minutes">{t('workflows.editor.modal.options.delayUnits.minutes')}</option>
              <option value="hours">{t('workflows.editor.modal.options.delayUnits.hours')}</option>
              <option value="days">{t('workflows.editor.modal.options.delayUnits.days')}</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );

  const renderWebhookConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="webhookUrl">{t('workflows.editor.modal.webhookUrl')}</Label>
        <Input
          id="webhookUrl"
          value={formData.config.webhookUrl || ''}
          onChange={(e: any) => updateConfig('webhookUrl', e.target.value)}
          placeholder={t('legacy.workflows.nodeEditor.webhookUrlPlaceholder')}
        />
      </div>

      <div>
        <Label htmlFor="method">{t('workflows.editor.modal.method')}</Label>
        <select
          id="method"
          value={formData.config.method || 'POST'}
          onChange={(e) => updateConfig('method', e.target.value)}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="GET">{t('legacy.workflows.nodeEditor.methods.get')}</option>
          <option value="POST">{t('legacy.workflows.nodeEditor.methods.post')}</option>
          <option value="PUT">{t('legacy.workflows.nodeEditor.methods.put')}</option>
          <option value="PATCH">{t('legacy.workflows.nodeEditor.methods.patch')}</option>
          <option value="DELETE">{t('legacy.workflows.nodeEditor.methods.delete')}</option>
        </select>
      </div>

      <div>
        <Label htmlFor="headers">{t('workflows.editor.modal.headers')}</Label>
        <Textarea
          id="headers"
          value={formData.config.headers || ''}
          onChange={(e: any) => updateConfig('headers', e.target.value)}
          placeholder='{"Authorization": "Bearer token"}'
          rows={3}
          className="font-mono text-xs"
        />
      </div>

      <div>
        <Label htmlFor="body">{t('workflows.editor.modal.body')}</Label>
        <Textarea
          id="body"
          value={formData.config.body || ''}
          onChange={(e: any) => updateConfig('body', e.target.value)}
          placeholder='{"key": "{{value}}"}'
          rows={3}
          className="font-mono text-xs"
        />
      </div>
    </div>
  );

  const renderEmailConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="to">{t('workflows.editor.modal.to')}</Label>
        <Input
          id="to"
          value={formData.config.to || ''}
          onChange={(e: any) => updateConfig('to', e.target.value)}
          placeholder={t('workflows.editor.modal.emailToPlaceholder')}
        />
      </div>

      <div>
        <Label htmlFor="subject">{t('workflows.editor.modal.subject')}</Label>
        <Input
          id="subject"
          value={formData.config.subject || ''}
          onChange={(e: any) => updateConfig('subject', e.target.value)}
          placeholder={t('workflows.editor.modal.subjectPlaceholder')}
        />
      </div>

      <div>
        <Label htmlFor="emailBody">{t('workflows.editor.modal.emailBody')}</Label>
        <PromptEditor
          value={formData.config.emailBody || ''}
          onChange={(value) => updateConfig('emailBody', value)}
          placeholder={t('workflows.editor.modal.emailBodyPlaceholder')}
          rows={5}
          availableVariables={availableVariables}
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="useAI"
          checked={formData.config.useAI || false}
          onChange={(e) => updateConfig('useAI', e.target.checked)}
          className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
        />
        <Label htmlFor="useAI" className="cursor-pointer">{t('workflows.editor.modal.useAI')}</Label>
      </div>
    </div>
  );

  const renderNotificationConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="channel">{t('workflows.editor.modal.channel')}</Label>
        <select
          id="channel"
          value={formData.config.channel || 'in_app'}
          onChange={(e) => updateConfig('channel', e.target.value)}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="in_app">{t('workflows.editor.modal.options.notificationChannels.in_app')}</option>
          <option value="push">{t('workflows.editor.modal.options.notificationChannels.push')}</option>
          <option value="sms">{t('workflows.editor.modal.options.notificationChannels.sms')}</option>
          <option value="slack">{t('workflows.editor.modal.options.notificationChannels.slack')}</option>
        </select>
      </div>

      <div>
        <Label htmlFor="message">{t('workflows.editor.modal.message')}</Label>
        <PromptEditor
          value={formData.config.message || ''}
          onChange={(value) => updateConfig('message', value)}
          placeholder={t('workflows.editor.modal.messagePlaceholder')}
          rows={3}
          availableVariables={availableVariables}
        />
      </div>
    </div>
  );

  const renderBusinessRuleConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="ruleEngine">{t('workflows.editor.modal.ruleEngine')}</Label>
        <select
          id="ruleEngine"
          value={formData.config.ruleEngine || 'custom'}
          onChange={(e) => updateConfig('ruleEngine', e.target.value)}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="drools">{t('workflows.editor.modal.options.ruleEngines.drools')}</option>
          <option value="custom">{t('workflows.editor.modal.options.ruleEngines.custom')}</option>
          <option value="ai">{t('workflows.editor.modal.options.ruleEngines.ai')}</option>
        </select>
      </div>

      <div>
        <Label htmlFor="rules">{t('workflows.editor.modal.rules')}</Label>
        <Textarea
          id="rules"
          value={formData.config.rules || ''}
          onChange={(e: any) => updateConfig('rules', e.target.value)}
          placeholder={t('workflows.editor.modal.rulesPlaceholder')}
          rows={6}
        />
      </div>
    </div>
  );

  const renderDataConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="dataSource">{t('workflows.editor.modal.dataSource')}</Label>
        <Input
          id="dataSource"
          value={formData.config.dataSource || ''}
          onChange={(e: any) => updateConfig('dataSource', e.target.value)}
          placeholder={t('workflows.editor.modal.dataSourcePlaceholder')}
        />
      </div>

      <div>
        <Label htmlFor="schema">{t('workflows.editor.modal.schema')}</Label>
        <Textarea
          id="schema"
          value={formData.config.schema || ''}
          onChange={(e: any) => updateConfig('schema', e.target.value)}
          placeholder='{"field": "type"}'
          rows={4}
          className="font-mono text-xs"
        />
      </div>
    </div>
  );

  const renderGenericConfig = () => (
    <div className="space-y-4">
      <div>
        <Label htmlFor="customConfig">{t('workflows.editor.modal.customConfig')}</Label>
        <Textarea
          id="customConfig"
          value={JSON.stringify(formData.config, null, 2)}
          onChange={(e: any) => {
            try {
              const parsed = JSON.parse(e.target.value);
              setFormData((prev) => ({ ...prev, config: parsed }));
            } catch (err) {
              // Invalid JSON, don't update
            }
          }}
          rows={8}
          className="font-mono text-xs"
        />
      </div>
    </div>
  );

  if (!node) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t('workflows.editor.modal.title')} - {node.data?.type || node.type}
          </DialogTitle>
          <DialogDescription>{t('workflows.editor.modal.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Basic Info */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="nodeName">{t('workflows.editor.modal.nodeName')}</Label>
              <Input
                id="nodeName"
                value={formData.name}
                onChange={(e: any) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={t('workflows.editor.modal.nodeNamePlaceholder')}
              />
            </div>
            <div>
              <Label htmlFor="nodeDescription">{t('workflows.editor.modal.nodeDescription')}</Label>
              <Textarea
                id="nodeDescription"
                value={formData.description}
                onChange={(e: any) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                placeholder={t('workflows.editor.modal.nodeDescriptionPlaceholder')}
                rows={2}
              />
            </div>
          </div>

          {/* Available Variables */}
          {Object.keys(availableVariables).length > 0 && (
            <div className="border-t pt-4">
              <h3 className="text-sm font-semibold mb-2">
                {t('workflows.editor.variables.availableTitle')}
              </h3>
              <div className="bg-blue-50 border border-blue-200 rounded p-2">
                <p className="text-xs text-blue-800 mb-2">
                  {t('workflows.editor.variables.availableDescription')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(availableVariables).map((varName) => (
                    <code
                      key={varName}
                      className="text-xs bg-white px-2 py-1 rounded border border-blue-300 text-blue-900 cursor-pointer hover:bg-blue-100"
                      onClick={() => {
                        navigator.clipboard.writeText(`{{${varName}}}`);
                      }}
                      title={t('workflows.editor.variables.copyTitle', {
                        value: String(availableVariables[varName]),
                      })}
                    >
                      {'{{'}{varName}{'}}'}
                    </code>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Node-specific Config */}
          <div className="border-t pt-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold">{t('workflows.editor.modal.configuration')}</h3>
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="text-xs text-blue-600 hover:text-blue-700 underline"
              >
                {showAdvanced
                  ? t('workflows.editor.modal.advancedToggle.form')
                  : t('workflows.editor.modal.advancedToggle.json')}
              </button>
            </div>

            {showAdvanced ? (
              <div>
                <Label htmlFor="advancedConfig">
                  {t('workflows.editor.modal.advancedConfigLabel')}
                </Label>
                <Textarea
                  id="advancedConfig"
                  value={JSON.stringify(formData.config, null, 2)}
                  onChange={(e: any) => {
                    try {
                      const parsed = JSON.parse(e.target.value);
                      setFormData((prev) => ({ ...prev, config: parsed }));
                    } catch (err) {
                      // Invalid JSON, don't update
                    }
                  }}
                  rows={12}
                  className="font-mono text-xs"
                />
                <p className="text-xs text-gray-500 mt-1">
                  {t('workflows.editor.modal.advancedWarning')}
                </p>
              </div>
            ) : (
              renderConfigFields()
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={handleSave}>{t('common.actions.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
