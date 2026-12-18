'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { Package, Download, Settings, CheckCircle, XCircle } from 'lucide-react';

export default function PluginsMarketplacePage() {
  const { t } = useI18n();
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const { data: availablePlugins, isLoading: loadingAvailable } =
    trpc.plugins.listAvailable.useQuery();
  const { data: installedPlugins, isLoading: loadingInstalled } =
    trpc.plugins.listInstalled.useQuery();

  const installMutation = trpc.plugins.install.useMutation({
    onSuccess: () => {
      // Refetch installed plugins
    },
  });

  const uninstallMutation = trpc.plugins.uninstall.useMutation({
    onSuccess: () => {
      // Refetch installed plugins
    },
  });

  const toggleMutation = trpc.plugins.toggle.useMutation({
    onSuccess: () => {
      // Refetch installed plugins
    },
  });

  const isInstalled = (pluginId: string) => {
    return installedPlugins?.some((p) => p.pluginId === pluginId);
  };

  const getInstalledPlugin = (pluginId: string) => {
    return installedPlugins?.find((p) => p.pluginId === pluginId);
  };

  const categories = [
    { value: 'ALL', label: t('legacy.workflows.plugins.categories.all') },
    { value: 'INTEGRATION', label: t('legacy.workflows.plugins.categories.integration') },
    { value: 'AI', label: t('legacy.workflows.plugins.categories.ai') },
    { value: 'NOTIFICATION', label: t('legacy.workflows.plugins.categories.notification') },
    { value: 'TRANSFORMATION', label: t('legacy.workflows.plugins.categories.transformation') },
    { value: 'DATABASE', label: t('legacy.workflows.plugins.categories.database') },
    { value: 'UTILITY', label: t('legacy.workflows.plugins.categories.utility') },
  ];

  const filteredPlugins =
    selectedCategory === 'ALL'
      ? availablePlugins
      : availablePlugins?.filter((p) => p.metadata.category === selectedCategory);

  return (
    <ProtectedRoute>
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">{t('legacy.workflows.plugins.title')}</h1>
            <p className="text-muted-foreground mt-1">
              {t('legacy.workflows.plugins.description')}
            </p>
          </div>
        </div>

        {/* Category Filter */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {categories.map((cat) => (
            <Button
              key={cat.value}
              variant={selectedCategory === cat.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCategory(cat.value)}
            >
              {cat.label}
            </Button>
          ))}
        </div>

        {/* Plugins Grid */}
        {loadingAvailable || loadingInstalled ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">{t('legacy.workflows.plugins.loading')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPlugins?.map((plugin) => {
              const installed = getInstalledPlugin(plugin.metadata.id);
              const isPluginInstalled = !!installed;

              return (
                <Card key={plugin.metadata.id} className="flex flex-col">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="text-4xl">{plugin.metadata.icon || '📦'}</div>
                        <div>
                          <CardTitle className="text-lg">{plugin.metadata.name}</CardTitle>
                          <p className="text-xs text-muted-foreground">
                            v{plugin.metadata.version} • {plugin.metadata.author}
                          </p>
                        </div>
                      </div>
                      {isPluginInstalled && (
                        <div className="flex items-center gap-1 text-xs">
                          {installed?.enabled ? (
                            <CheckCircle className="h-4 w-4 text-green-600" />
                          ) : (
                            <XCircle className="h-4 w-4 text-gray-400" />
                          )}
                        </div>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col justify-between">
                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">
                        {plugin.metadata.description}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {plugin.metadata.tags?.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-1 text-xs bg-secondary rounded-md"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      {!isPluginInstalled ? (
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() =>
                            installMutation.mutate({
                              pluginId: plugin.metadata.id,
                              config: {},
                            })
                          }
                          disabled={installMutation.isPending}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          {t('legacy.workflows.plugins.actions.install')}
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant={installed?.enabled ? 'outline' : 'default'}
                            onClick={() =>
                              toggleMutation.mutate({
                                id: installed!.id,
                                enabled: !installed?.enabled,
                              })
                            }
                            disabled={toggleMutation.isPending}
                          >
                            {installed?.enabled
                              ? t('legacy.workflows.plugins.actions.disable')
                              : t('legacy.workflows.plugins.actions.enable')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              // Navigate to config page
                            }}
                          >
                            <Settings className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              uninstallMutation.mutate({
                                id: installed!.id,
                              })
                            }
                            disabled={uninstallMutation.isPending}
                          >
                            {t('legacy.workflows.plugins.actions.uninstall')}
                          </Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {filteredPlugins?.length === 0 && (
          <div className="text-center py-12">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">{t('legacy.workflows.plugins.empty')}</p>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
