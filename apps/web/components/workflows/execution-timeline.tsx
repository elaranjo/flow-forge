'use client';

import { Card, CardContent } from '@flowforge/ui';
import { NodeStatusBadge } from './execution-status-badge';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useMemo, useState, useCallback } from 'react';
import { useI18n } from '@/providers/i18n-provider';

interface ExecutionLog {
  id: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: 'started' | 'completed' | 'failed';
  input?: any;
  output?: any;
  error?: string;
  duration?: number;
  timestamp: Date;
}

interface ExecutionTimelineProps {
  logs: ExecutionLog[];
}

export function ExecutionTimeline({ logs }: ExecutionTimelineProps) {
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const { t, locale } = useI18n();
  const getNodeTypeLabel = useCallback(
    (type: string) => {
      const key = `workflows.form.nodeTypes.${type}`;
      const label = t(key);
      return label === key ? type : label;
    },
    [t],
  );

  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3,
      }),
    [locale],
  );

  const toggleNode = (nodeId: string) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(nodeId)) {
      newExpanded.delete(nodeId);
    } else {
      newExpanded.add(nodeId);
    }
    setExpandedNodes(newExpanded);
  };

  const formatDuration = (ms?: number) => {
    if (!ms) return '-';
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatTimestamp = (date: Date) => timeFormatter.format(new Date(date));

  // Group logs by nodeId to show start and completion together
  const nodeGroups = logs.reduce((acc, log) => {
    if (!acc[log.nodeId]) {
      acc[log.nodeId] = [];
    }
    acc[log.nodeId].push(log);
    return acc;
  }, {} as Record<string, ExecutionLog[]>);

  return (
    <div className="space-y-4">
      {Object.entries(nodeGroups).map(([nodeId, nodeLogs]) => {
        const latestLog = nodeLogs[nodeLogs.length - 1];
        const isExpanded = expandedNodes.has(nodeId);
        const startLog = nodeLogs.find((l) => l.status === 'started');
        const endLog = nodeLogs.find((l) => l.status === 'completed' || l.status === 'failed');

        return (
          <Card key={nodeId} className="border-brand-border">
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleNode(nodeId)}
                      className="text-brand-muted hover:text-brand-foreground transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    <div>
                      <h4 className="font-medium text-brand-foreground">{latestLog.nodeName}</h4>
                      <p className="text-sm text-brand-muted">
                        {getNodeTypeLabel(latestLog.nodeType)} • {nodeId}
                      </p>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 ml-7 space-y-3">
                      {/* Timeline */}
                      <div className="space-y-2">
                        {startLog && (
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-brand-muted">{t('workflows.executions.timeline.started')}</span>
                            <span className="text-brand-foreground">
                              {formatTimestamp(startLog.timestamp)}
                            </span>
                          </div>
                        )}
                        {endLog && (
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-brand-muted">
                              {endLog.status === 'completed'
                                ? t('workflows.executions.timeline.completed')
                                : t('workflows.executions.timeline.failed')}
                            </span>
                            <span className="text-brand-foreground">
                              {formatTimestamp(endLog.timestamp)}
                            </span>
                          </div>
                        )}
                        {endLog?.duration && (
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-brand-muted">
                              {t('workflows.executions.timeline.duration')}
                            </span>
                            <span className="text-brand-foreground">
                              {formatDuration(endLog.duration)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Input */}
                      {startLog?.input && (
                        <div>
                          <h5 className="text-sm font-medium text-brand-foreground mb-1">
                            {t('workflows.executions.timeline.input')}:
                          </h5>
                          <pre className="text-xs bg-brand-surface-muted p-2 rounded border border-brand-border overflow-x-auto">
                            {JSON.stringify(startLog.input, null, 2)}
                          </pre>
                        </div>
                      )}

                      {/* Output */}
                      {endLog?.output && (
                        <div>
                          <h5 className="text-sm font-medium text-brand-foreground mb-1">
                            {t('workflows.executions.timeline.output')}:
                          </h5>
                          <pre className="text-xs bg-brand-surface-muted p-2 rounded border border-brand-border overflow-x-auto">
                            {JSON.stringify(endLog.output, null, 2)}
                          </pre>
                        </div>
                      )}

                      {/* Error */}
                      {endLog?.error && (
                        <div>
                          <h5 className="text-sm font-medium text-brand-danger mb-1">
                            {t('workflows.executions.timeline.error')}:
                          </h5>
                          <pre className="text-xs bg-brand-danger/10 text-brand-danger p-2 rounded border border-brand-danger/20 overflow-x-auto">
                            {endLog.error}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2">
                  <NodeStatusBadge status={latestLog.status} />
                  {endLog?.duration && (
                    <span className="text-xs text-brand-muted">{formatDuration(endLog.duration)}</span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
