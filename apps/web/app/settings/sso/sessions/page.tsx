'use client';

import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@flowforge/ui';
import { Button } from '@flowforge/ui';
import { useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { Shield, User, Clock, XCircle, Loader2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { enUS, es, ptBR } from 'date-fns/locale';

export default function SSOSessionsPage() {
  return (
    <ProtectedRoute>
      <SSOSessionsContent />
    </ProtectedRoute>
  );
}

function SSOSessionsContent() {
  const { t, locale } = useI18n();
  const dateLocale = locale === 'pt' ? ptBR : locale === 'es' ? es : enUS;
  const { toast } = useToast();
  const utils = trpc.useUtils();

  const { data: sessions, isLoading } = trpc.sso.listSessions.useQuery();

  const revokeSessionMutation = trpc.sso.revokeSession.useMutation({
    onSuccess: () => {
      toast({
        title: t('legacy.settings.sso.sessions.toasts.revokedTitle'),
        description: t('legacy.settings.sso.sessions.toasts.revokedDescription'),
      });
      utils.sso.listSessions.invalidate();
    },
    onError: (error) => {
      toast({
        title: t('legacy.settings.sso.sessions.toasts.errorTitle'),
        description: error.message,
        variant: 'error',
      });
    },
  });

  const handleRevokeSession = (sessionId: string) => {
    if (confirm(t('legacy.settings.sso.sessions.confirmRevoke'))) {
      revokeSessionMutation.mutate({ sessionId });
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t('legacy.settings.sso.sessions.title')}</h1>
          <p className="text-brand-muted">{t('legacy.settings.sso.sessions.description')}</p>
        </div>
        <Card>
          <CardContent className="py-8 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-brand-muted" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">{t('legacy.settings.sso.sessions.title')}</h1>
        <p className="text-brand-muted">
          {t('legacy.settings.sso.sessions.description')}
        </p>
      </div>

      {!sessions || sessions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Shield className="h-12 w-12 mx-auto mb-4 text-brand-muted" />
            <p className="text-lg font-medium mb-2">{t('legacy.settings.sso.sessions.emptyTitle')}</p>
            <p className="text-brand-muted">
              {t('legacy.settings.sso.sessions.emptyDescription')}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {sessions.map((session) => (
            <Card key={session.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-brand-primary/10 rounded-lg">
                      <Shield className="h-5 w-5 text-brand-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">
                        {session.user.name || session.user.email}
                      </CardTitle>
                      <CardDescription className="flex items-center gap-4 mt-1">
                        <span className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          {session.user.email}
                        </span>
                        <span className="flex items-center gap-1">
                          <Shield className="h-3 w-3" />
                          {session.provider.name}
                        </span>
                      </CardDescription>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleRevokeSession(session.sessionId)}
                    disabled={revokeSessionMutation.isPending}
                  >
                    <XCircle className="h-4 w-4 mr-1" />
                    {t('legacy.settings.sso.sessions.revoke')}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-6 text-sm text-brand-muted">
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    <span>
                      {t('legacy.settings.sso.sessions.created', {
                        time: formatDistanceToNow(new Date(session.createdAt), {
                          addSuffix: true,
                          locale: dateLocale,
                        }),
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    <span>
                      {t('legacy.settings.sso.sessions.expires', {
                        time: formatDistanceToNow(new Date(session.expiresAt), {
                          addSuffix: true,
                          locale: dateLocale,
                        }),
                      })}
                    </span>
                  </div>
                </div>
                {session.nameId && (
                  <div className="mt-3 p-3 bg-brand-surface rounded-md">
                    <p className="text-xs text-brand-muted mb-1">{t('legacy.settings.sso.sessions.sessionId')}</p>
                    <p className="text-sm font-mono">{session.sessionId}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
