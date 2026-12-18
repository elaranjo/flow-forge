'use client';

import { useState } from 'react';
import { Button } from '@flowforge/ui';
import {
  CheckCircle2,
  Copy,
  Check,
  Eye,
  Building2,
  User,
  Key,
  Mail,
  ExternalLink,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface TenantCredentialsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  data: {
    tenantName: string;
    tenantSlug: string;
    adminName: string;
    adminEmail: string;
    initialPassword?: string;
    activationLink?: string;
  } | null;
  onImpersonate?: () => void;
}

export function TenantCredentialsDialog({
  isOpen,
  onClose,
  data,
  onImpersonate,
}: TenantCredentialsDialogProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!isOpen || !data) return null;

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success(`${field} copiado!`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const copyAllCredentials = () => {
    const text = `🏢 Organização: ${data.tenantName} (/${data.tenantSlug})
👤 Administrador: ${data.adminName}
📧 E-mail: ${data.adminEmail}
🔑 Senha Inicial: ${data.initialPassword || 'Definida por e-mail'}
🌐 Link de Acesso: ${data.activationLink || 'http://localhost:3007/login'}`;

    navigator.clipboard.writeText(text);
    setCopiedField('all');
    toast.success('Todas as credenciais foram copiadas!');
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-brand-foreground">
                Organização Provisionada com Sucesso!
              </h3>
              <p className="text-xs text-brand-muted">
                Copie as credenciais iniciais para fornecer ao cliente ou acesse diretamente.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-brand-muted hover:text-brand-foreground transition-colors p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Credentials Card */}
        <div className="bg-brand-surface-highlight/40 border border-brand-border rounded-lg p-4 space-y-3.5">
          {/* Organization */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-brand-muted flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" /> Organização:
            </span>
            <span className="font-semibold text-brand-foreground">
              {data.tenantName} <span className="text-brand-muted font-normal">({data.tenantSlug})</span>
            </span>
          </div>

          {/* Admin Email */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-brand-muted flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" /> Login / E-mail:
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-brand-foreground">{data.adminEmail}</span>
              <button
                onClick={() => copyToClipboard(data.adminEmail, 'E-mail')}
                className="text-brand-muted hover:text-brand-foreground"
                title="Copiar e-mail"
              >
                {copiedField === 'E-mail' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Initial Password */}
          {data.initialPassword && (
            <div className="flex items-center justify-between text-xs pt-1 border-t border-brand-border">
              <span className="text-brand-muted flex items-center gap-1.5">
                <Key className="h-3.5 w-3.5 text-amber-500" /> Senha Inicial:
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold bg-brand-surface px-2 py-0.5 rounded border border-brand-border text-emerald-500 select-all">
                  {data.initialPassword}
                </span>
                <button
                  onClick={() => copyToClipboard(data.initialPassword!, 'Senha')}
                  className="text-brand-muted hover:text-brand-foreground"
                  title="Copiar senha"
                >
                  {copiedField === 'Senha' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Activation Link */}
          {data.activationLink && (
            <div className="pt-2 border-t border-brand-border text-xs">
              <div className="text-brand-muted mb-1 flex items-center gap-1.5">
                <ExternalLink className="h-3.5 w-3.5" /> Link de Ativação / Definição de Senha:
              </div>
              <div className="flex items-center gap-2 bg-brand-surface p-2 rounded border border-brand-border">
                <span className="font-mono text-[11px] text-brand-muted truncate flex-1 select-all">
                  {data.activationLink}
                </span>
                <button
                  onClick={() => copyToClipboard(data.activationLink!, 'Link')}
                  className="text-brand-muted hover:text-brand-foreground flex-shrink-0"
                  title="Copiar link"
                >
                  {copiedField === 'Link' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={copyAllCredentials}
            className="w-full sm:w-auto inline-flex items-center gap-2 text-xs"
          >
            {copiedField === 'all' ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span>Copiar Todas as Credenciais</span>
          </Button>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {onImpersonate && (
              <Button
                type="button"
                variant="outline"
                onClick={onImpersonate}
                className="inline-flex items-center gap-1.5 text-xs text-brand-primary"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Entrar no Workspace</span>
              </Button>
            )}
            <Button type="button" onClick={onClose} className="text-xs">
              Concluir
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
