'use client';

import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@flowforge/ui';
import {
  X,
  Building2,
  User,
  Sparkles,
  Key,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';

interface TenantProvisionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void;
  isSubmitting: boolean;
}

const provisionSchema = z.object({
  name: z.string().trim().min(1, 'Nome da organização é obrigatório').max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/i, 'Slug deve conter apenas letras, números ou hífen')
    .min(3, 'Slug deve ter pelo menos 3 caracteres')
    .max(40),
  domain: z
    .string()
    .trim()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, 'Formato de domínio inválido')
    .toLowerCase()
    .optional()
    .or(z.literal('')),
  plan: z.enum(['ESSENTIAL', 'PRO', 'ENTERPRISE']),
  language: z.enum(['pt', 'en', 'es']),
  adminName: z.string().trim().min(1, 'Nome do administrador é obrigatório').max(120),
  adminEmail: z.string().trim().email('E-mail do administrador inválido'),
  adminPassword: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres').optional().or(z.literal('')),
  seedDefaultPipeline: z.boolean().default(true),
  sendInviteEmail: z.boolean().default(true),
});

type ProvisionFormData = z.infer<typeof provisionSchema>;

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function generateRandomPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const numbers = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + numbers + symbols;
  let pwd = '';
  pwd += upper[Math.floor(Math.random() * upper.length)];
  pwd += lower[Math.floor(Math.random() * lower.length)];
  pwd += numbers[Math.floor(Math.random() * numbers.length)];
  pwd += symbols[Math.floor(Math.random() * symbols.length)];
  for (let i = 4; i < length; i++) {
    pwd += all[Math.floor(Math.random() * all.length)];
  }
  return pwd.split('').sort(() => Math.random() - 0.5).join('');
}

export function TenantProvisionDialog({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
}: TenantProvisionDialogProps) {
  const [formData, setFormData] = useState<ProvisionFormData>({
    name: '',
    slug: '',
    domain: '',
    plan: 'PRO',
    language: 'pt',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
    seedDefaultPipeline: true,
    sendInviteEmail: true,
  });

  const [passwordMode, setPasswordMode] = useState<'random' | 'manual'>('random');
  const [generatedPassword, setGeneratedPassword] = useState<string>(() => generateRandomPassword());
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [slugEdited, setSlugEdited] = useState(false);

  if (!isOpen) return null;

  const handleGenerateNewPassword = () => {
    const newPwd = generateRandomPassword();
    setGeneratedPassword(newPwd);
  };

  const handleCopyPassword = () => {
    const pwdToCopy = passwordMode === 'random' ? generatedPassword : formData.adminPassword;
    if (pwdToCopy) {
      navigator.clipboard.writeText(pwdToCopy);
      setCopied(true);
      toast.success('Senha copiada para a área de transferência!');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const finalPassword = passwordMode === 'random' ? generatedPassword : formData.adminPassword;
      const validated = provisionSchema.parse({
        ...formData,
        adminPassword: finalPassword || undefined,
      });

      const payload = {
        ...validated,
        adminPassword: finalPassword || undefined,
        domain: validated.domain || undefined,
      };

      onSubmit(payload);
    } catch (error: any) {
      const newErrors: Record<string, string> = {};
      const issues = error instanceof z.ZodError ? error.issues : error?.issues;
      if (Array.isArray(issues)) {
        issues.forEach((err: any) => {
          newErrors[err.path[0]] = err.message;
        });
      }
      setErrors(newErrors);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-brand-border bg-brand-surface sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[3px] bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-brand-foreground">
                Cadastrar Nova Organização
              </h2>
              <p className="text-xs text-brand-muted">
                Provisione o workspace e defina as credenciais do administrador inicial.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-brand-muted hover:text-brand-foreground transition-colors p-1 rounded-md"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Section 1: Organization details */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-primary border-b border-brand-border pb-1">
              <Building2 className="h-3.5 w-3.5" />
              <span>1. Dados da Empresa / Workspace</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                  Nome da Empresa *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Clínica OdontoLife"
                  value={formData.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      name,
                      slug: slugEdited ? prev.slug : slugify(name),
                    }));
                  }}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                  Identificador (Slug) *
                </label>
                <input
                  type="text"
                  placeholder="odontolife"
                  value={formData.slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setFormData({ ...formData, slug: e.target.value });
                  }}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                {errors.slug && <p className="text-xs text-red-500 mt-1">{errors.slug}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                  Plano Contratado
                </label>
                <select
                  value={formData.plan}
                  onChange={(e) => setFormData({ ...formData, plan: e.target.value as any })}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="ESSENTIAL">Gratuito (CRM não incluído)</option>
                  <option value="PRO">PRO (Workflows + CRM + Agentes)</option>
                  <option value="ENTERPRISE">Enterprise (Tudo Ilimitado + Whitelabel)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                  Domínio Customizado (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="crm.odontolife.com.br"
                  value={formData.domain}
                  onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                {errors.domain && <p className="text-xs text-red-500 mt-1">{errors.domain}</p>}
              </div>
            </div>
          </div>

          {/* Section 2: Initial Administrator Account */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-primary border-b border-brand-border pb-1">
              <User className="h-3.5 w-3.5" />
              <span>2. Administrador Principal (Login Master)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                  Nome do Responsável *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Dr. Marcos Silva"
                  value={formData.adminName}
                  onChange={(e) => setFormData({ ...formData, adminName: e.target.value })}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                {errors.adminName && <p className="text-xs text-red-500 mt-1">{errors.adminName}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                  E-mail de Acesso *
                </label>
                <input
                  type="email"
                  placeholder="marcos@odontolife.com.br"
                  value={formData.adminEmail}
                  onChange={(e) => setFormData({ ...formData, adminEmail: e.target.value })}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
                {errors.adminEmail && <p className="text-xs text-red-500 mt-1">{errors.adminEmail}</p>}
              </div>
            </div>

            {/* Password Strategy */}
            <div className="space-y-3 bg-brand-surface-highlight/30 p-4 rounded-[3px] border border-brand-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-brand-foreground">
                  <Key className="h-3.5 w-3.5 text-brand-primary" />
                  <span>Definição de Senha Inicial</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setPasswordMode('random')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      passwordMode === 'random'
                        ? 'bg-brand-primary text-brand-on-primary'
                        : 'text-brand-muted hover:text-brand-foreground'
                    }`}
                  >
                    Aleatória Forte
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasswordMode('manual')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      passwordMode === 'manual'
                        ? 'bg-brand-primary text-brand-on-primary'
                        : 'text-brand-muted hover:text-brand-foreground'
                    }`}
                  >
                    Digitar Manualmente
                  </button>
                </div>
              </div>

              {passwordMode === 'random' ? (
                <div className="flex items-center gap-2">
                  <div className="flex-1 font-mono text-sm bg-brand-surface border border-brand-border px-3 py-2 rounded-[3px] text-brand-foreground tracking-wider select-all">
                    {generatedPassword}
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateNewPassword}
                    className="p-2 border border-brand-border rounded-[3px] text-brand-muted hover:text-brand-foreground hover:bg-brand-surface transition-colors"
                    title="Gerar outra senha"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPassword}
                    className="p-2 border border-brand-border rounded-[3px] text-brand-muted hover:text-brand-foreground hover:bg-brand-surface transition-colors"
                    title="Copiar senha"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Digite a senha inicial (mínimo 12 caracteres)"
                    value={formData.adminPassword || ''}
                    onChange={(e) => setFormData({ ...formData, adminPassword: e.target.value })}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 pr-10 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  {errors.adminPassword && <p className="text-xs text-red-500 mt-1">{errors.adminPassword}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Workspace Seeding & Options */}
          <div className="space-y-3 bg-brand-surface-highlight/50 p-4 rounded-[3px] border border-brand-border">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-muted">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Opções de Inicialização (Preset)</span>
            </div>

            <label className="flex items-center gap-3 cursor-pointer text-sm text-brand-foreground">
              <input
                type="checkbox"
                checked={formData.seedDefaultPipeline}
                onChange={(e) => setFormData({ ...formData, seedDefaultPipeline: e.target.checked })}
                className="h-4 w-4 rounded border-brand-border text-brand-primary focus:ring-brand-primary"
              />
              <span>Criar funil de vendas padrão (6 etapas pré-configuradas)</span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer text-sm text-brand-foreground">
              <input
                type="checkbox"
                checked={formData.sendInviteEmail}
                onChange={(e) => setFormData({ ...formData, sendInviteEmail: e.target.checked })}
                className="h-4 w-4 rounded border-brand-border text-brand-primary focus:ring-brand-primary"
              />
              <span>Enviar e-mail com credenciais e link de ativação para o administrador</span>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-brand-border">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Provisionando...' : 'Criar Organização & Convidar'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
