'use client';

import { useState } from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge } from '@flowforge/ui';
import { trpc } from '@/lib/trpc';
import { Key, Trash2, RefreshCw, CheckCircle, AlertCircle, ExternalLink } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useToast } from '@flowforge/ui';

export default function OAuthAccountsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [selectedProvider, setSelectedProvider] = useState<'GOOGLE' | 'MICROSOFT' | null>(null);

  // Fetch OAuth connections
  const { data: connections, refetch } = trpc.oauthConnections.list.useQuery();

  // Mutations
  const createAuthUrlMutation = trpc.oauthConnections.createAuthUrl.useMutation({
    onSuccess: (data) => {
      if (data.authUrl) {
        window.open(data.authUrl, '_blank');
      }
    },
    onError: (e: any) => {
      toast({
        title: 'Error',
        description: e.message,
        variant: 'error',
      });
    },
  });

  const revokeMutation = trpc.oauthConnections.revoke.useMutation({
    onSuccess: () => {
      toast({ title: 'Account disconnected' });
      refetch();
    },
    onError: (e: any) => {
      toast({
        title: 'Error',
        description: e.message,
        variant: 'error',
      });
    },
  });

  const handleConnect = (provider: 'GOOGLE' | 'MICROSOFT') => {
    createAuthUrlMutation.mutate({ provider });
  };

  const handleDisconnect = (connectionId: string) => {
    if (confirm('Are you sure you want to disconnect this account?')) {
      revokeMutation.mutate({ connectionId });
    }
  };

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  const getScopesText = (scopes: string[]) => {
    if (!scopes || scopes.length === 0) return 'No scopes';
    return scopes.join(', ');
  };

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">OAuth Accounts</h1>
          <p className="text-sm text-muted-foreground">
            Manage your connected Google and Microsoft accounts for calendar and email access.
          </p>
        </div>

        {/* Connection Cards */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Google */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-[3px]">
                  <svg className="h-6 w-6 text-emerald-600" viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="currentColor"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                </div>
                <div>
                  <CardTitle>Google</CardTitle>
                  <CardDescription>Calendar, Email, Drive, Contacts</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {connections?.find((c: any) => c.provider === 'GOOGLE') ? (
                <ConnectedAccount
                  connection={connections.find((c: any) => c.provider === 'GOOGLE')}
                  onDisconnect={handleDisconnect}
                  onRefresh={refetch}
                />
              ) : (
                <Button onClick={() => handleConnect('GOOGLE')} className="w-full">
                  Connect Google Account
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Microsoft */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-sky-500/10 border border-sky-500/20 rounded-[3px]">
                  <svg className="h-6 w-6 text-sky-600" viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M11.4 24H0V12.6h11.4V24zM24 24H12.6V12.6H24V24zM11.4 11.4H0V0h11.4v11.4zm12.6 0H12.6V0H24v11.4z"
                    />
                  </svg>
                </div>
                <div>
                  <CardTitle>Microsoft</CardTitle>
                  <CardDescription>Outlook, OneDrive, Contacts</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {connections?.find((c: any) => c.provider === 'MICROSOFT') ? (
                <ConnectedAccount
                  connection={connections.find((c: any) => c.provider === 'MICROSOFT')}
                  onDisconnect={handleDisconnect}
                  onRefresh={refetch}
                />
              ) : (
                <Button onClick={() => handleConnect('MICROSOFT')} className="w-full">
                  Connect Microsoft Account
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Connection Details */}
        {connections && connections.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Connected Accounts Details</CardTitle>
              <CardDescription>
                View detailed information about your connected accounts
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {connections.map((conn: any) => (
                  <div key={conn.id} className="border border-brand-border rounded-[3px] p-4 bg-brand-surface">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Key className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">
                          {conn.provider} - {conn.email || 'Connected Account'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {isExpired(conn.expiresAt) ? (
                          <Badge variant="destructive">
                            <AlertCircle className="h-3 w-3 mr-1" />
                            Expired
                          </Badge>
                        ) : (
                          <Badge variant="success">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Active
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="text-sm text-muted-foreground space-y-1">
                      <p>
                        <strong>Connected:</strong>{' '}
                        {new Date(conn.createdAt).toLocaleDateString()}
                      </p>
                      {conn.expiresAt && (
                        <p>
                          <strong>Expires:</strong>{' '}
                          {new Date(conn.expiresAt).toLocaleDateString()}
                        </p>
                      )}
                      <p className="text-xs">
                        <strong>Scopes:</strong> {getScopesText(conn.scopes)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedRoute>
  );
}

interface ConnectedAccountProps {
  connection: any;
  onDisconnect: (connectionId: string) => void;
  onRefresh: () => void;
}

function ConnectedAccount({ connection, onDisconnect, onRefresh }: ConnectedAccountProps) {
  const expired = connection.expiresAt && new Date(connection.expiresAt) < new Date();

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <CheckCircle className="h-4 w-4 text-green-600" />
        <span className="text-sm font-medium">
          {connection.email || 'Connected'}
        </span>
      </div>

      {expired && (
        <div className="text-sm text-destructive flex items-center gap-1">
          <AlertCircle className="h-4 w-4" />
          Token expired - please reconnect
        </div>
      )}

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          className="flex-1"
        >
          <RefreshCw className="h-3.5 w-3.5 mr-1" />
          Refresh
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onDisconnect(connection.id)}
          className="flex-1 text-destructive hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5 mr-1" />
          Disconnect
        </Button>
      </div>
    </div>
  );
}
