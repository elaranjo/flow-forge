'use client';

import { useState, useMemo } from 'react';
import { Plus, Trash2, Edit, Save, X, AlertTriangle } from 'lucide-react';
import { Card, CardContent, Button, Badge, useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { usePermissions } from '@/hooks/use-permissions';
import { trpc } from '@/lib/trpc';

interface ProviderCredential {
  id: string;
  provider: string;
  apiKey: string;
  baseUrl: string | null;
  isDefault: boolean;
  enabled: boolean;
}

interface FormData {
  provider: string;
  apiKey: string;
  baseUrl: string;
  isDefault: boolean;
  enabled: boolean;
}

const emptyForm: FormData = {
  provider: '',
  apiKey: '',
  baseUrl: '',
  isDefault: false,
  enabled: true,
};

export default function AdminCredentialsPage() {
  const { toast } = useToast();
  const { isRoot } = usePermissions();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<FormData>(emptyForm);

  const { data, isPending, refetch } = trpc.platformAdmin.listCredentials.useQuery(
    undefined,
    { enabled: isRoot },
  );

  const upsertMutation = (trpc.platformAdmin.upsertCredential as any).useMutation({
    onSuccess: () => {
      toast({ variant: 'success', title: 'Credential saved', description: 'The provider credential has been saved successfully.' });
      refetch();
      resetForm();
    },
    onError: (error: any) => {
      toast({ variant: 'error', title: 'Error', description: error.message });
    },
  });

  const deleteMutation = (trpc.platformAdmin.deleteCredential as any).useMutation({
    onSuccess: () => {
      toast({ variant: 'success', title: 'Credential deleted', description: 'The provider credential has been removed.' });
      refetch();
    },
    onError: (error: any) => {
      toast({ variant: 'error', title: 'Error', description: error.message });
    },
  });

  const credentials = useMemo(() => (data ?? []) as ProviderCredential[], [data]);

  const resetForm = () => {
    setFormData(emptyForm);
    setEditingId(null);
    setIsFormOpen(false);
  };

  const handleEdit = (credential: ProviderCredential) => {
    setFormData({
      provider: credential.provider,
      apiKey: '',
      baseUrl: credential.baseUrl ?? '',
      isDefault: credential.isDefault,
      enabled: credential.enabled,
    });
    setEditingId(credential.id);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      provider: formData.provider,
      apiKey: formData.apiKey,
      isDefault: formData.isDefault,
      enabled: formData.enabled,
    };
    if (formData.baseUrl.trim()) {
      payload.baseUrl = formData.baseUrl.trim();
    }
    upsertMutation.mutate(payload);
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate({ id });
  };

  if (!isRoot) {
    return (
      <ProtectedRoute>
        <div className="p-6 text-center">
          <h1 className="text-2xl font-bold text-brand-foreground mb-2">Access Denied</h1>
          <p className="text-brand-muted">You do not have permission to view this page.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-brand-foreground">Provider Credentials</h1>
            <p className="text-brand-muted">Manage API keys for LLM providers (OpenAI, Anthropic, etc.).</p>
          </div>
          {!isFormOpen && (
            <Button onClick={() => { setFormData(emptyForm); setEditingId(null); setIsFormOpen(true); }}>
              <Plus className="h-4 w-4 mr-2" />
              Add Credential
            </Button>
          )}
        </div>

        {/* Security Warning */}
        <div className="flex items-start gap-3 rounded-[3px] border border-brand-warning/30 bg-brand-warning-surface p-4">
          <AlertTriangle className="h-5 w-5 text-brand-warning mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-brand-warning-foreground">Security Notice</p>
            <p className="text-sm text-brand-warning-foreground/90">
              API keys are encrypted at rest and redacted in the UI. When editing a credential, you must re-enter the full API key.
            </p>
          </div>
        </div>

        {/* Add/Edit Form */}
        {isFormOpen && (
          <Card>
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-brand-foreground mb-1">Provider</label>
                    <input
                      type="text"
                      value={formData.provider}
                      onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                      placeholder="e.g. openai, anthropic, google"
                      required
                      className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-brand-foreground mb-1">
                      API Key {editingId && <span className="text-brand-muted font-normal">(re-enter to update)</span>}
                    </label>
                    <input
                      type="password"
                      value={formData.apiKey}
                      onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                      placeholder="sk-..."
                      required
                      className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-brand-foreground mb-1">
                    Base URL <span className="text-brand-muted font-normal">(optional, for custom endpoints)</span>
                  </label>
                  <input
                    type="url"
                    value={formData.baseUrl}
                    onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>
                <div className="flex items-center gap-6">
                  <label className="flex items-center gap-2 text-sm text-brand-foreground">
                    <input
                      type="checkbox"
                      checked={formData.isDefault}
                      onChange={(e) => setFormData({ ...formData, isDefault: e.target.checked })}
                      className="rounded-[2px] border-brand-border"
                    />
                    Default provider
                  </label>
                  <label className="flex items-center gap-2 text-sm text-brand-foreground">
                    <input
                      type="checkbox"
                      checked={formData.enabled}
                      onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                      className="rounded-[2px] border-brand-border"
                    />
                    Enabled
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="submit" disabled={upsertMutation.isPending}>
                    <Save className="h-4 w-4 mr-2" />
                    {editingId ? 'Update' : 'Create'} Credential
                  </Button>
                  <Button type="button" variant="outline" onClick={resetForm}>
                    <X className="h-4 w-4 mr-2" />
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isPending ? (
              <div className="p-8 text-center text-brand-muted">Loading...</div>
            ) : credentials.length === 0 ? (
              <div className="p-8 text-center">
                <h3 className="text-lg font-semibold text-brand-foreground mb-2">No credentials configured</h3>
                <p className="text-brand-muted mb-4">Add your first provider API key to enable AI features.</p>
                <Button onClick={() => { setFormData(emptyForm); setIsFormOpen(true); }}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Credential
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-brand-border bg-brand-surface-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">Provider</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">API Key</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">Base URL</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">Status</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {credentials.map((credential) => (
                      <tr key={credential.id} className="hover:bg-brand-surface-muted transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-brand-foreground">
                          {credential.provider}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted font-mono">
                          {credential.apiKey}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted">
                          {credential.baseUrl || <span className="italic font-mono text-xs">Default</span>}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <div className="flex items-center gap-2">
                            {credential.isDefault && (
                              <Badge variant="cyan">
                                Default
                              </Badge>
                            )}
                            <Badge variant={credential.enabled ? 'success' : 'destructive'}>
                              {credential.enabled ? 'Enabled' : 'Disabled'}
                            </Badge>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleEdit(credential)}
                              className="text-brand-muted hover:text-brand-foreground transition-colors"
                              title="Edit"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(credential.id)}
                              className="text-brand-muted hover:text-red-600 transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
