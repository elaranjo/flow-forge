'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import { Card, Button, Input, Label } from '@flowforge/ui';
import { Save, Eye, EyeOff, CheckCircle, AlertCircle } from 'lucide-react';

interface ConfigFormProps {
  currentAccountSid?: string;
  currentAuthToken?: string;
  currentFromNumber?: string;
  onSave: (params: {
    accountSid: string;
    authToken: string;
    fromNumber: string;
  }) => Promise<void>;
  isSaving: boolean;
  error?: string;
  success?: boolean;
}

export function ConfigForm({
  currentAccountSid,
  currentAuthToken,
  currentFromNumber,
  onSave,
  isSaving,
  error,
  success,
}: ConfigFormProps) {
  void currentAccountSid;
  void currentAuthToken;
  const { t } = useI18n();
  const [fromNumber, setFromNumber] = useState('');
  const [localSuccess, setLocalSuccess] = useState(false);

  useEffect(() => {
    if (currentFromNumber) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setFromNumber(currentFromNumber);
    }
  }, [currentFromNumber]);

  useEffect(() => {
    if (success) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setLocalSuccess(true);
      const timer = setTimeout(() => setLocalSuccess(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fromNumber.trim()) return;

    await onSave({
      accountSid: '', // Deprecated / handled by backend
      authToken: '',  // Deprecated / handled by backend
      fromNumber: fromNumber.trim(),
    });
  };

  return (
    <Card className="p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-brand-foreground mb-4">{t('whatsapp.form.title')}</h2>
          <p className="text-sm text-brand-muted mb-4">{t('whatsapp.form.description')}</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="fromNumber">
            {t('whatsapp.form.fromNumber')}
            <span className="text-red-500 ml-1">*</span>
          </Label>
          <Input
            id="fromNumber"
            value={fromNumber}
            onChange={(e) => {
              setFromNumber(e.target.value);
              setLocalSuccess(false);
            }}
            placeholder={t('whatsapp.form.fromNumberPlaceholder')}
            disabled={isSaving}
            autoComplete="off"
          />
          <p className="text-xs text-brand-muted">{t('whatsapp.form.fromNumberHelp')}</p>
        </div>

        {localSuccess && (
          <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-lg">
            <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-800 dark:text-green-200">{t('whatsapp.messages.configSaved')}</p>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg">
            <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
            <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
          </div>
        )}

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={
              isSaving ||
              !fromNumber.trim()
            }
            className="gap-2"
          >
            {isSaving ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                {t('common.saving')}
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                {t('whatsapp.form.saveButton')}
              </>
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
