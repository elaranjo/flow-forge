'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { TrendingUp, Activity, AlertCircle, Clock, Download } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

export default function WorkflowAnalyticsPage() {
  const params = useParams();
  const workflowId = params.id as string;
  const { t, locale } = useI18n();

  const [dateRange, setDateRange] = useState({
    // eslint-disable-next-line react-hooks/purity -- useState initializer, runs once on mount
    from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 dias
    to: new Date(),
  });

  const { data: metrics, isLoading } = trpc.workflows.getWorkflowMetrics.useQuery({
    workflowId,
    from: dateRange.from,
    to: dateRange.to,
  });

  const numberFormatter = useMemo(
    () => new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : locale === 'es' ? 'es-ES' : 'en-US'),
    [locale]
  );

  const formatNumber = (value: number) => numberFormatter.format(value);
  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
    return `${(ms / 60000).toFixed(2)}min`;
  };

  const exportToCSV = () => {
    if (!metrics) return;

    const csvData = [
      [t('legacy.workflows.analytics.csv.metric'), t('legacy.workflows.analytics.csv.value')],
      [t('legacy.workflows.analytics.kpis.totalExecutions'), metrics.executions.total],
      [t('legacy.workflows.analytics.status.completed'), metrics.executions.completed],
      [t('legacy.workflows.analytics.status.failed'), metrics.executions.failed],
      [t('legacy.workflows.analytics.status.cancelled'), metrics.executions.cancelled],
      [t('legacy.workflows.analytics.kpis.successRate'), `${metrics.executions.successRate.toFixed(2)}%`],
      [t('legacy.workflows.analytics.kpis.avgDuration'), `${metrics.performance.avgDuration}ms`],
      [t('legacy.workflows.analytics.kpis.minDuration'), `${metrics.performance.minDuration}ms`],
      [t('legacy.workflows.analytics.kpis.maxDuration'), `${metrics.performance.maxDuration}ms`],
      [t('legacy.workflows.analytics.kpis.p50Duration'), `${metrics.performance.p50Duration}ms`],
      [t('legacy.workflows.analytics.kpis.p95Duration'), `${metrics.performance.p95Duration}ms`],
      [t('legacy.workflows.analytics.kpis.totalErrors'), metrics.errors.totalErrors],
    ];

    const csv = csvData.map(row => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workflow-metrics-${workflowId}-${new Date().toISOString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

    return (
      <ProtectedRoute>
        <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('legacy.workflows.analytics.title')}</h1>
            <p className="text-sm text-brand-muted mt-1">
              {t('legacy.workflows.analytics.description')}
            </p>
          </div>

          {/* Date Range Picker & Export */}
          <div className="flex gap-4 items-center">
            <Button onClick={exportToCSV} variant="outline" size="sm" disabled={!metrics}>
              <Download className="h-4 w-4 mr-2" />
              {t('legacy.workflows.analytics.exportCsv')}
            </Button>
            <div className="flex flex-col">
              <label className="text-xs text-brand-muted mb-1">{t('legacy.workflows.analytics.from')}</label>
              <input
                type="date"
                className="px-3 py-1 border rounded text-sm"
                value={dateRange.from.toISOString().split('T')[0]}
                onChange={(e) =>
                  setDateRange((prev) => ({
                    ...prev,
                    from: new Date(e.target.value),
                  }))
                }
              />
            </div>
            <div className="flex flex-col">
              <label className="text-xs text-brand-muted mb-1">{t('legacy.workflows.analytics.to')}</label>
              <input
                type="date"
                className="px-3 py-1 border rounded text-sm"
                value={dateRange.to.toISOString().split('T')[0]}
                onChange={(e) =>
                  setDateRange((prev) => ({
                    ...prev,
                    to: new Date(e.target.value),
                  }))
                }
              />
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-md border bg-card p-8 text-center">
            <p className="text-brand-muted">{t('legacy.workflows.analytics.loading')}</p>
          </div>
        ) : !metrics ? (
          <div className="rounded-md border bg-card p-8 text-center">
            <p className="text-brand-muted">{t('legacy.workflows.analytics.noMetrics')}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t('legacy.workflows.analytics.kpis.successRate')}</CardTitle>
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {metrics.executions.successRate.toFixed(1)}%
                  </div>
                  <p className="text-xs text-brand-muted">
                    {t('legacy.workflows.analytics.completedOfTotal', {
                      completed: formatNumber(metrics.executions.completed),
                      total: formatNumber(metrics.executions.total),
                    })}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t('legacy.workflows.analytics.kpis.totalExecutions')}</CardTitle>
                  <Activity className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatNumber(metrics.executions.total)}
                  </div>
                  <p className="text-xs text-brand-muted">
                    {t('legacy.workflows.analytics.completedFailed', {
                      completed: formatNumber(metrics.executions.completed),
                      failed: formatNumber(metrics.executions.failed),
                    })}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t('legacy.workflows.analytics.kpis.avgDuration')}</CardTitle>
                  <Clock className="h-4 w-4 text-amber-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatDuration(metrics.performance.avgDuration)}
                  </div>
                  <p className="text-xs text-brand-muted">
                    {t('legacy.workflows.analytics.minMaxDuration', {
                      min: formatDuration(metrics.performance.minDuration),
                      max: formatDuration(metrics.performance.maxDuration),
                    })}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t('legacy.workflows.analytics.kpis.errorRate')}</CardTitle>
                  <AlertCircle className="h-4 w-4 text-red-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {((metrics.executions.failed / metrics.executions.total) * 100).toFixed(
                      1
                    )}
                    %
                  </div>
                  <p className="text-xs text-brand-muted">
                    {t('legacy.workflows.analytics.totalErrors', {
                      count: formatNumber(metrics.errors.totalErrors),
                    })}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Execution Status Pie Chart */}
            <Card>
              <CardHeader>
                <CardTitle>{t('legacy.workflows.analytics.executionStatusDistribution')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={[
                        {
                          name: t('legacy.workflows.analytics.status.completed'),
                          value: metrics.executions.completed,
                          color: '#10b981',
                        },
                        {
                          name: t('legacy.workflows.analytics.status.failed'),
                          value: metrics.executions.failed,
                          color: '#ef4444',
                        },
                        {
                          name: t('legacy.workflows.analytics.status.cancelled'),
                          value: metrics.executions.cancelled,
                          color: '#6b7280',
                        },
                      ]}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name}: ${(((percent ?? 0) * 100)).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {[
                        {
                          name: t('legacy.workflows.analytics.status.completed'),
                          value: metrics.executions.completed,
                          color: '#10b981',
                        },
                        {
                          name: t('legacy.workflows.analytics.status.failed'),
                          value: metrics.executions.failed,
                          color: '#ef4444',
                        },
                        {
                          name: t('legacy.workflows.analytics.status.cancelled'),
                          value: metrics.executions.cancelled,
                          color: '#6b7280',
                        },
                      ].map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Performance Metrics Bar Chart */}
            <Card>
              <CardHeader>
                <CardTitle>{t('legacy.workflows.analytics.performanceMetrics')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart
                    data={[
                      { name: t('legacy.workflows.analytics.axis.min'), duration: metrics.performance.minDuration },
                      { name: t('legacy.workflows.analytics.axis.p50'), duration: metrics.performance.p50Duration },
                      { name: t('legacy.workflows.analytics.axis.avg'), duration: metrics.performance.avgDuration },
                      { name: t('legacy.workflows.analytics.axis.p95'), duration: metrics.performance.p95Duration },
                      { name: t('legacy.workflows.analytics.axis.max'), duration: metrics.performance.maxDuration },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis
                      label={{
                        value: t('legacy.workflows.analytics.durationMs'),
                        angle: -90,
                        position: 'insideLeft',
                      }}
                    />
                    <Tooltip formatter={(value) => `${formatDuration(value as number)}`} />
                    <Legend />
                    <Bar dataKey="duration" fill="#3b82f6" name={t('legacy.workflows.analytics.duration')} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Errors by Type */}
            {Object.keys(metrics.errors.errorsByType).length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t('legacy.workflows.analytics.errorsByType')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart
                      data={Object.entries(metrics.errors.errorsByType).map(([type, count]) => ({
                        type,
                        count,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="type" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="count" fill="#ef4444" name={t('legacy.workflows.analytics.errorCount')} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {/* Performance Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>{t('legacy.workflows.analytics.performanceDistribution')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-brand-muted">{t('legacy.workflows.analytics.p50Median')}</span>
                      <span className="font-semibold">
                        {formatDuration(metrics.performance.p50Duration)}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full"
                        style={{
                          width: `${
                            (metrics.performance.p50Duration /
                              metrics.performance.maxDuration) *
                            100
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-brand-muted">{t('legacy.workflows.analytics.p95Percentile')}</span>
                      <span className="font-semibold">
                        {formatDuration(metrics.performance.p95Duration)}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-amber-600 h-2 rounded-full"
                        style={{
                          width: `${
                            (metrics.performance.p95Duration /
                              metrics.performance.maxDuration) *
                            100
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-brand-muted">{t('legacy.workflows.analytics.maxDuration')}</span>
                      <span className="font-semibold">
                        {formatDuration(metrics.performance.maxDuration)}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-red-600 h-2 rounded-full w-full" />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Execution Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>{t('legacy.workflows.analytics.executionStatus')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-4 bg-green-50 rounded-lg">
                    <div className="text-3xl font-bold text-green-600">
                      {formatNumber(metrics.executions.completed)}
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {t('legacy.workflows.analytics.status.completed')}
                    </div>
                  </div>
                  <div className="text-center p-4 bg-red-50 rounded-lg">
                    <div className="text-3xl font-bold text-red-600">
                      {formatNumber(metrics.executions.failed)}
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {t('legacy.workflows.analytics.status.failed')}
                    </div>
                  </div>
                  <div className="text-center p-4 bg-gray-50 rounded-lg">
                    <div className="text-3xl font-bold text-gray-600">
                      {formatNumber(metrics.executions.cancelled)}
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {t('legacy.workflows.analytics.status.cancelled')}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Top Slow Nodes */}
            {metrics.topSlowNodes.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t('legacy.workflows.analytics.slowestNodes')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {metrics.topSlowNodes.map((node, index) => (
                      <div
                        key={node.nodeId}
                        className="flex items-center justify-between p-3 border rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          <div className="text-lg font-bold text-gray-400">
                            #{index + 1}
                          </div>
                          <div>
                            <p className="font-medium text-sm">{node.nodeName}</p>
                            <p className="text-xs text-brand-muted">{node.nodeId}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-sm">
                            {formatDuration(node.avgDuration)}
                          </p>
                          <p className="text-xs text-brand-muted">{t('legacy.workflows.analytics.avgDurationLabel')}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Errors by Node */}
            {Object.keys(metrics.errors.errorsByNode).length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t('legacy.workflows.analytics.errorsByNode')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2">{t('legacy.workflows.analytics.nodeId')}</th>
                        <th className="text-right py-2">{t('legacy.workflows.analytics.errorCount')}</th>
                        <th className="text-right py-2">{t('legacy.workflows.analytics.percentOfTotal')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(metrics.errors.errorsByNode as Record<string, number>)
                        .sort((a, b) => Number(b[1]) - Number(a[1]))
                        .slice(0, 10)
                        .map(([nodeId, count]) => (
                          <tr key={nodeId} className="border-b hover:bg-gray-50">
                            <td className="py-2">{nodeId}</td>
                            <td className="text-right">{count}</td>
                            <td className="text-right">
                              {((Number(count) / metrics.errors.totalErrors) * 100).toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
