'use client';

import { useState, useEffect } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import { Card, Button, Input, Label } from '@flowforge/ui';
import { Save, Eye, EyeOff, CheckCircle, AlertCircle } from 'lucide-react';

interface BotTokenFormProps {
  currentToken?: string;
  onSave: (token: string) => Promise<void>;
  isSaving: boolean;
  error?: string;
  success?: boolean;
}

/**
 * Formulário para configurar o token do bot do Telegram
 */
export function BotTokenForm({
  currentToken,
  onSave,
  isSaving,
  error,
  success,
}: BotTokenFormProps) {
  const { t } = useI18n();
  const [botToken, setBotToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [localSuccess, setLocalSuccess] = useState(false);

  useEffect(() => {
    if (currentToken) {
      // Mostrar apenas parte do token por segurança
      // eslint-disable-next-line react-hooks/immutability -- function defined inside component intentionally
      const maskedToken = maskToken(currentToken);
       
      setBotToken(maskedToken);
    }
  }, [currentToken]);

  useEffect(() => {
    if (success) {
       
      setLocalSuccess(true);
      const timer = setTimeout(() => setLocalSuccess(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [success]);

   
  const maskToken = (token: string): string => {
    if (token.length < 20) return token;
    const parts = token.split(':');
    if (parts.length !== 2) return token;
    return `${parts[0]}:${'*'.repeat(20)}...`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!botToken.trim()) {
      return;
    }

    // Se o token está mascarado, não enviar
    if (botToken.includes('*')) {
      return;
    }

    await onSave(botToken.trim());
  };

  const handleTokenChange = (value: string) => {
    setBotToken(value);
    setLocalSuccess(false);
  };

  const isTokenMasked = botToken.includes('*');

  return (
    <Card className="p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-brand-foreground mb-4">
            {t('telegram.form.title')}
          </h2>
          <p className="text-sm text-brand-muted mb-4">
            {t('telegram.form.description')}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="botToken">
            {t('telegram.form.botToken')}
            <span className="text-red-500 ml-1">*</span>
          </Label>
          
          <div className="relative">
            <Input
              id="botToken"
              type={showToken ? 'text' : 'password'}
              value={botToken}
              onChange={(e) => handleTokenChange(e.target.value)}
              placeholder={t('telegram.form.botTokenPlaceholder')}
              disabled={isSaving}
              className="pr-10"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => setShowToken(!showToken)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-foreground transition-colors"
              tabIndex={-1}
            >
              {showToken ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          <p className="text-xs text-brand-muted">
            {t('telegram.form.botTokenHelp')}
          </p>
        </div>

        {/* Mensagem de sucesso */}
        {localSuccess && (
          <div className="flex items-center gap-2 p-3 bg-brand-success-surface border border-brand-success/30 rounded-[3px]">
            <CheckCircle className="h-4 w-4 text-brand-success" />
            <p className="text-sm text-brand-success-foreground">
              {t('telegram.messages.configSaved')}
            </p>
          </div>
        )}

        {/* Mensagem de erro */}
        {error && (
          <div className="flex items-center gap-2 p-3 bg-brand-danger-surface border border-brand-danger/30 rounded-[3px]">
            <AlertCircle className="h-4 w-4 text-brand-danger" />
            <p className="text-sm text-brand-danger-foreground">{error}</p>
          </div>
        )}

        {/* Aviso se token está mascarado */}
        {isTokenMasked && (
          <div className="flex items-center gap-2 p-3 bg-brand-surface-muted border border-brand-border rounded-[3px]">
            <AlertCircle className="h-4 w-4 text-brand-primary" />
            <p className="text-sm text-brand-foreground">
              {t('telegram.form.tokenMasked')}
            </p>
          </div>
        )}

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={isSaving || !botToken.trim() || isTokenMasked}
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
                {t('telegram.form.saveButton')}
              </>
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
