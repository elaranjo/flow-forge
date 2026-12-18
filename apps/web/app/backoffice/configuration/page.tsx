'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent, Badge } from '@flowforge/ui';
import { trpc } from '@/lib/trpc';
import { usePermissions } from '@/hooks/use-permissions';

export default function BackofficeConfigurationPage() {
  const { isRoot } = usePermissions();

  const { data: credentials } = trpc.platformAdmin.listCredentials.useQuery(
    undefined,
    { enabled: isRoot },
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">
          Platform Configuration
        </h1>
        <p className="text-sm text-brand-muted mt-1">
          Manage platform provider credentials and integration settings.
        </p>
      </div>

      <div className="space-y-4">
        <Card className="bg-brand-surface border-brand-border">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Provider Credentials</CardTitle>
            <CardDescription>
              Configured integration providers across the workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {credentials && credentials.length > 0 ? (
                credentials.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-4 rounded-[3px] border border-brand-border bg-brand-surface-highlight/30"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-[3px] bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center font-mono font-bold uppercase text-xs">
                        {c.provider.slice(0, 2)}
                      </div>
                      <div>
                        <div className="font-semibold text-brand-foreground flex items-center gap-2">
                          <span>{c.provider.toUpperCase()}</span>
                          {c.isDefault && (
                            <Badge variant="cyan" className="text-[10px]">
                              Default
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-brand-muted font-mono">{c.apiKey}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge variant={c.enabled ? 'success' : 'secondary'}>
                        {c.enabled ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-sm text-brand-muted">
                  No providers configured. Environment defaults are used as fallback.
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
