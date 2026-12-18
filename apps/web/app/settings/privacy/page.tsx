'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { AlertCircle, Download, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@flowforge/ui';
import { getApiBaseUrl } from '@/lib/env';
import { ProtectedRoute } from '@/components/auth/protected-route';

type PrivacyExportRequest = {
  protocol: string;
  scope: 'SELF' | 'TENANT';
  status: string;
  requestedAt: string;
  updatedAt?: string;
  processedAt?: string | null;
  artifactExpiresAt?: string | null;
  artifactSizeBytes?: number | null;
};

type PrivacyErasureRequest = {
  protocol: string;
  requesterUserId: string;
  scope: 'SELF' | 'TENANT';
  status: 'AWAITING_APPROVAL' | 'APPROVED' | 'PROCESSING' | 'PARTIAL' | 'COMPLETED' | 'REJECTED';
  requestedAt: string;
  impactPreview: { countsKnown?: number; countsUnknown?: Array<{ source: string; reason: string }> };
  sources: Array<{ sourceKey: string; status: string; affectedCount: number | null; action: string; reasonCode: string | null; exceptionOwner: string | null; exceptionDueAt: string | null }>;
};

type ErasureSource = PrivacyErasureRequest['sources'][number];

function ErasureSourceReview({
  source,
  onClassify,
  onHold,
}: {
  source: ErasureSource;
  onClassify: (sourceKey: string, action: 'DELETE' | 'ANONYMIZE' | 'PROVIDER_REQUEST' | 'NOT_APPLICABLE', reasonCode: string, evidenceReference: string) => void;
  onHold: (sourceKey: string, reasonCode: string, owner: string, dueAt: string, evidenceReference: string) => void;
}) {
  const [action, setAction] = useState<'DELETE' | 'ANONYMIZE' | 'PROVIDER_REQUEST' | 'NOT_APPLICABLE'>('DELETE');
  const [reasonCode, setReasonCode] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [holdOwner, setHoldOwner] = useState('');
  const [holdDueAt, setHoldDueAt] = useState('');

  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-medium">Registrar decisão para esta fonte</summary>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        <label className="grid gap-1 text-xs">Decisão
          <select className="rounded-md border bg-background px-2 py-2 text-sm" value={action} onChange={(event) => setAction(event.target.value as typeof action)}>
            <option value="DELETE">Excluir fonte elegível</option>
            <option value="ANONYMIZE">Desidentificar</option>
            <option value="PROVIDER_REQUEST">Solicitar ação ao provedor</option>
            <option value="NOT_APPLICABLE">Não se aplica</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs">Código do motivo
          <input className="rounded-md border bg-background px-2 py-2 text-sm" value={reasonCode} onChange={(event) => setReasonCode(event.target.value)} maxLength={80} />
        </label>
        <label className="grid gap-1 text-xs md:col-span-2">Referência da política ou evidência
          <input className="rounded-md border bg-background px-2 py-2 text-sm" value={evidenceReference} onChange={(event) => setEvidenceReference(event.target.value)} maxLength={255} />
        </label>
        <Button size="sm" variant="outline" disabled={reasonCode.trim().length < 3 || evidenceReference.trim().length < 3} onClick={() => onClassify(source.sourceKey, action, reasonCode.trim(), evidenceReference.trim())}>Salvar classificação</Button>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium">Registrar retenção excepcional</summary>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          <label className="grid gap-1 text-xs">Código do fundamento
            <input className="rounded-md border bg-background px-2 py-2 text-sm" value={reasonCode} onChange={(event) => setReasonCode(event.target.value)} maxLength={80} />
          </label>
          <label className="grid gap-1 text-xs">Responsável pela revisão
            <input className="rounded-md border bg-background px-2 py-2 text-sm" value={holdOwner} onChange={(event) => setHoldOwner(event.target.value)} maxLength={160} />
          </label>
          <label className="grid gap-1 text-xs">Prazo de revisão
            <input className="rounded-md border bg-background px-2 py-2 text-sm" type="datetime-local" value={holdDueAt} onChange={(event) => setHoldDueAt(event.target.value)} />
          </label>
          <Button size="sm" variant="outline" disabled={reasonCode.trim().length < 3 || holdOwner.trim().length < 2 || !holdDueAt || evidenceReference.trim().length < 3} onClick={() => onHold(source.sourceKey, reasonCode.trim(), holdOwner.trim(), holdDueAt, evidenceReference.trim())}>Salvar exceção</Button>
        </div>
      </details>
    </details>
  );
}

const statusLabels: Record<string, string> = {
  RECEIVED: 'Recebida', VERIFYING: 'Em verificação', QUEUED: 'Na fila', PROCESSING: 'Preparando arquivo',
  PARTIAL: 'Disponível com fontes pendentes', COMPLETED: 'Pronta para download', FAILED: 'Não foi possível preparar',
};

const erasureStatusLabels: Record<string, string> = {
  AWAITING_APPROVAL: 'Aguardando revisão independente', APPROVED: 'Aprovada; processamento pendente',
  PROCESSING: 'Em processamento', PARTIAL: 'Parcial; há fontes pendentes', COMPLETED: 'Concluída', REJECTED: 'Não aprovada',
};

const erasureSourceStatusLabels: Record<string, string> = {
  REVIEW_REQUIRED: 'Revisão necessária', PENDING: 'Aguardando processamento', PROCESSING: 'Em processamento',
  FAILED: 'Pendente de nova tentativa ou revisão', COMPLETED: 'Concluída', NOT_APPLICABLE: 'Não aplicável',
  RETENTION_HOLD: 'Retida por exceção aprovada',
};

function erasureSourceIssueLabel(source: ErasureSource): string | null {
  if (source.status === 'RETENTION_HOLD') {
    return `Retida por ${source.exceptionOwner ?? 'responsável não informado'} até ${source.exceptionDueAt ? new Date(source.exceptionDueAt).toLocaleDateString('pt-BR') : 'prazo não informado'}.`;
  }
  switch (source.reasonCode) {
    case 'DEPENDENT_RECORDS_REMAIN': return 'Há registros vinculados que precisam ser tratados antes desta fonte.';
    case 'PRIVACY_PROTOCOL_RETENTION_REQUIRED': return 'O protocolo de eliminação precisa ser preservado para explicar esta solicitação.';
    case 'SOURCE_ACTION_HANDLER_REQUIRED': return 'Esta fonte requer ação externa ou revisão manual antes da conclusão.';
    case 'EXTERNAL_OBJECT_DELETION_UNVERIFIED': return 'A remoção do arquivo no armazenamento de origem ainda não foi confirmada. O protocolo segue parcial para evitar informar uma exclusão incompleta.';
    case 'ANONYMIZATION_HANDLER_REQUIRED': return 'A desidentificação desta fonte ainda não está disponível.';
    case 'SOURCE_PROCESSING_FAILED': return 'O processamento falhou. A fonte continua pendente e pode ser tentada novamente.';
    default:
      if (source.reasonCode?.startsWith('UNSAFE_SCOPE_')) return 'Não foi possível confirmar um escopo seguro para tratar esta fonte.';
      if (source.status === 'FAILED') return 'Esta fonte continua pendente de revisão ou tratamento.';
      return null;
  }
}

function erasureProcessingNotice(payload: unknown): string {
  if (!payload || typeof payload !== 'object' || !('status' in payload)) {
    return 'O processamento foi iniciado ou retomado. Atualize o protocolo para consultar o resultado de cada fonte.';
  }
  const result = payload as { status?: unknown; sources?: Array<{ status?: unknown }> };
  if (result.status === 'COMPLETED') return 'Processamento concluído: todas as fontes aplicáveis têm resultado verificável.';
  if (result.status === 'PARTIAL') {
    const pending = result.sources?.filter((source) => source.status !== 'COMPLETED' && source.status !== 'NOT_APPLICABLE').length;
    return `A eliminação permanece parcial${pending === undefined ? '' : `: ${pending} fonte(s) continuam pendentes`}. Nenhuma conclusão total foi registrada; consulte o motivo por fonte abaixo.`;
  }
  if (result.status === 'PROCESSING' || result.status === 'APPROVED') return 'O processamento ainda está em andamento. O protocolo mostrará o resultado por fonte quando atualizar.';
  return 'O estado do protocolo foi atualizado. Consulte o resultado de cada fonte abaixo.';
}

function errorMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'message' in payload) {
    const message = (payload as { message?: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) return message.join(' ');
  }
  return 'Não foi possível concluir a solicitação. Tente novamente.';
}

export default function PrivacySettingsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [requests, setRequests] = useState<PrivacyExportRequest[]>([]);
  const [erasureRequests, setErasureRequests] = useState<PrivacyErasureRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const erasureAttemptRef = useRef<{ scope: 'SELF' | 'TENANT'; idempotencyKey: string } | null>(null);
  const isTenantAdmin = session?.user?.role === 'ADMIN';

  const loadRequests = useCallback(async () => {
    if (!session?.accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${session.accessToken}` };
      const [exportResponse, erasureResponse] = await Promise.all([
        fetch(`${getApiBaseUrl()}/privacy/exports`, { headers, cache: 'no-store' }),
        fetch(`${getApiBaseUrl()}/privacy/erasures`, { headers, cache: 'no-store' }),
      ]);
      const [exportPayload, erasurePayload] = await Promise.all([
        exportResponse.json().catch(() => null), erasureResponse.json().catch(() => null),
      ]);
      if (!exportResponse.ok) throw new Error(errorMessage(exportPayload));
      if (!erasureResponse.ok) throw new Error(errorMessage(erasurePayload));
      setRequests(Array.isArray(exportPayload) ? exportPayload as PrivacyExportRequest[] : []);
      setErasureRequests(Array.isArray(erasurePayload) ? erasurePayload as PrivacyErasureRequest[] : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar as solicitações.');
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken]);

  useEffect(() => { void loadRequests(); }, [loadRequests]);

  async function createRequest(scope: 'SELF' | 'TENANT') {
    if (!session?.accessToken) {
      setError('Sua sessão expirou. Entre novamente para continuar.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`${getApiBaseUrl()}/privacy/exports`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(`Solicitação recebida. Protocolo: ${payload.protocol}. O processamento começou; acompanhe o estado abaixo.`);
      await loadRequests();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível abrir a solicitação.');
    } finally {
      setSubmitting(false);
    }
  }

  async function downloadRequest(protocol: string) {
    if (!session?.accessToken) return;
    setError(null);
    try {
      const response = await fetch(`${getApiBaseUrl()}/privacy/exports/${encodeURIComponent(protocol)}/download`, {
        headers: { Authorization: `Bearer ${session.accessToken}` }, cache: 'no-store',
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(errorMessage(payload));
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${protocol}.json.gz`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível baixar o arquivo.');
    }
  }

  async function createErasureRequest(scope: 'SELF' | 'TENANT') {
    if (!session?.accessToken) {
      setError('Sua sessão expirou. Entre novamente para continuar.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (!erasureAttemptRef.current || erasureAttemptRef.current.scope !== scope) {
        erasureAttemptRef.current = { scope, idempotencyKey: crypto.randomUUID() };
      }
      const attempt = erasureAttemptRef.current;
      const response = await fetch(`${getApiBaseUrl()}/privacy/erasures`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, idempotencyKey: attempt.idempotencyKey }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload));
      erasureAttemptRef.current = null;
      setNotice(`Pedido de eliminação registrado com o protocolo ${payload.protocol}. Nenhum dado foi apagado: a solicitação aguarda revisão e aprovação conforme a política aplicável.`);
      await loadRequests();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível abrir a solicitação de eliminação.');
    } finally {
      setSubmitting(false);
    }
  }

  async function erasureAction(protocol: string, path: string, body?: Record<string, string>) {
    if (!session?.accessToken) return;
    if ((path === 'approve' || path === 'process') && !window.confirm('Esta ação inicia ou retoma a eliminação das fontes classificadas para exclusão. Fontes com retenção, dependências ou ação ainda não suportada permanecerão pendentes. Deseja continuar?')) return;
    setError(null);
    try {
      const response = await fetch(`${getApiBaseUrl()}/privacy/erasures/${encodeURIComponent(protocol)}/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload));
      setNotice(path === 'approve' || path === 'process'
        ? erasureProcessingNotice(payload)
        : 'A revisão foi registrada. O protocolo mostra o estado atualizado por fonte.');
      await loadRequests();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível atualizar o protocolo.');
    }
  }

  function classifySource(request: PrivacyErasureRequest, sourceKey: string, action: 'DELETE' | 'ANONYMIZE' | 'PROVIDER_REQUEST' | 'NOT_APPLICABLE', reasonCode: string, evidenceReference: string) {
    void erasureAction(request.protocol, `sources/${encodeURIComponent(sourceKey)}/classification`, { action, reasonCode, evidenceReference });
  }

  function recordRetentionHold(request: PrivacyErasureRequest, sourceKey: string, reasonCode: string, owner: string, dueAt: string, evidenceReference: string) {
    if (Number.isNaN(Date.parse(dueAt))) return;
    void erasureAction(request.protocol, `sources/${encodeURIComponent(sourceKey)}/retention-hold`, {
      reasonCode, owner, dueAt: new Date(dueAt).toISOString(), evidenceReference,
    });
  }

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-4xl space-y-6 p-6">
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Privacidade e seus dados</h1>
          <p className="mt-2 text-muted-foreground">Solicite uma exportação ou peça a eliminação dos dados. Cada pedido fica vinculado à sua conta e ao tenant da sessão.</p>
        </header>

        {error && <Alert variant="danger"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
        {notice && <Alert><ShieldCheck className="h-4 w-4" /><AlertDescription role="status">{notice}</AlertDescription></Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Solicitar exportação</CardTitle>
            <CardDescription>Confirme o e-mail da sua conta antes de solicitar. Um administrador pode solicitar os dados do tenant inteiro.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button onClick={() => void createRequest('SELF')} disabled={submitting || sessionStatus !== 'authenticated'}>
              <Download className="mr-2 h-4 w-4" />Meus dados
            </Button>
            {isTenantAdmin && <Button variant="outline" onClick={() => void createRequest('TENANT')} disabled={submitting || sessionStatus !== 'authenticated'}>Dados do tenant</Button>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Solicitar eliminação</CardTitle>
            <CardDescription>O pedido abre uma revisão por fonte e não apaga dados imediatamente. A execução depende da política de retenção aplicável, de eventuais obrigações e de aprovação independente.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => void createErasureRequest('SELF')} disabled={submitting || sessionStatus !== 'authenticated'}>
              <Trash2 className="mr-2 h-4 w-4" />Meus dados
            </Button>
            {isTenantAdmin && <Button variant="outline" onClick={() => void createErasureRequest('TENANT')} disabled={submitting || sessionStatus !== 'authenticated'}>Dados do tenant</Button>}
          </CardContent>
        </Card>

        <section className="space-y-3" aria-labelledby="privacy-erasure-heading">
          <h2 id="privacy-erasure-heading" className="text-xl font-semibold">Pedidos de eliminação</h2>
          {erasureRequests.length === 0 ? (
            <Card><CardContent className="py-6 text-sm text-muted-foreground">Nenhum pedido de eliminação registrado.</CardContent></Card>
          ) : erasureRequests.map((request) => {
            const knownRows = request.sources.reduce((sum, source) => sum + (source.affectedCount ?? 0), 0);
            const unknownSources = request.sources.filter((source) => source.affectedCount === null).length;
            const pendingSources = request.sources.filter((source) => !['COMPLETED', 'NOT_APPLICABLE'].includes(source.status)).length;
            return (
              <Card key={request.protocol}>
                <CardContent className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><p className="font-mono text-sm font-medium">{request.protocol}</p><p className="text-sm text-muted-foreground">{request.scope === 'TENANT' ? 'Tenant' : 'Meus dados'} · {new Date(request.requestedAt).toLocaleString('pt-BR')}</p></div>
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{erasureStatusLabels[request.status] ?? 'Estado atualizado'}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">Prévia: {knownRows.toLocaleString('pt-BR')} registros em fontes contáveis · {unknownSources} fontes sem contagem segura · {pendingSources} fontes ainda não concluídas.</p>
                  <p className="text-xs text-muted-foreground">O pedido só será informado como concluído quando todas as fontes aplicáveis tiverem resultado verificável.</p>
                  <details className="rounded-md border p-3">
                      <summary className="cursor-pointer text-sm font-medium">{request.status === 'AWAITING_APPROVAL' && isTenantAdmin ? 'Revisar fontes' : 'Ver andamento por fonte'} ({request.sources.length})</summary>
                      <div className="mt-3 max-h-96 space-y-2 overflow-auto">
                        {request.sources.map((source) => (
                          <div key={source.sourceKey} className="rounded border p-2 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono">{source.sourceKey}</span>
                              <span className="text-xs text-muted-foreground">{source.affectedCount === null ? 'contagem não comprovada' : `${source.affectedCount} registros`} · {source.action} · {erasureSourceStatusLabels[source.status] ?? 'Estado atualizado'}</span>
                            </div>
                            {erasureSourceIssueLabel(source) && <p className="mt-1 text-xs text-muted-foreground">{erasureSourceIssueLabel(source)}</p>}
                            {isTenantAdmin && request.status === 'AWAITING_APPROVAL' && source.status === 'REVIEW_REQUIRED' && <ErasureSourceReview
                              source={source}
                              onClassify={(sourceKey, action, reasonCode, evidenceReference) => classifySource(request, sourceKey, action, reasonCode, evidenceReference)}
                              onHold={(sourceKey, reasonCode, owner, dueAt, evidenceReference) => recordRetentionHold(request, sourceKey, reasonCode, owner, dueAt, evidenceReference)}
                            />}
                          </div>
                        ))}
                      </div>
                  </details>
                  {isTenantAdmin && request.status === 'AWAITING_APPROVAL' && request.requesterUserId !== session?.user?.id && (
                    <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => void erasureAction(request.protocol, 'approve')}>Aprovar e iniciar eliminação</Button>
                      <Button size="sm" variant="outline" onClick={() => {
                        const reason = window.prompt('Fundamento para rejeitar a solicitação:');
                        if (reason?.trim()) void erasureAction(request.protocol, 'reject', { reason: reason.trim() });
                      }}>Rejeitar solicitação</Button>
                    </div>
                  )}
                  {isTenantAdmin && request.status === 'PARTIAL' && (
                    <Button size="sm" variant="outline" onClick={() => void erasureAction(request.protocol, 'process')}>Retomar eliminação</Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </section>

        <section className="space-y-3" aria-labelledby="privacy-requests-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="privacy-requests-heading" className="text-xl font-semibold">Solicitações anteriores</h2>
            <Button variant="outline" size="sm" onClick={() => void loadRequests()} disabled={loading || sessionStatus !== 'authenticated'}><RefreshCw className="mr-2 h-4 w-4" />Atualizar</Button>
          </div>
          {loading ? <p role="status" className="text-sm text-muted-foreground">Carregando solicitações…</p> : requests.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Você ainda não tem solicitações registradas.</CardContent></Card>
          ) : requests.map((request) => (
            <Card key={request.protocol}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div><p className="font-mono text-sm font-medium">{request.protocol}</p><p className="text-sm text-muted-foreground">{request.scope === 'TENANT' ? 'Tenant' : 'Meus dados'} · {new Date(request.requestedAt).toLocaleString('pt-BR')}</p></div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{statusLabels[request.status] ?? 'Estado atualizado'}</span>
                  {['COMPLETED', 'PARTIAL'].includes(request.status) && request.artifactExpiresAt && new Date(request.artifactExpiresAt) > new Date() && (
                    <Button size="sm" onClick={() => void downloadRequest(request.protocol)}><Download className="mr-2 h-4 w-4" />Baixar pacote</Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
        <p className="text-sm text-muted-foreground">Os pacotes ficam disponíveis por 24 horas. O manifesto lista fontes e exclusões; solicitações parciais identificam fontes cujo escopo ainda precisa de revisão. Esta ferramenta cobre os dados locais estruturados que têm escopo comprovável no banco.</p>
      </main>
    </ProtectedRoute>
  );
}
