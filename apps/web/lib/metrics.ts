export function renderWebMetrics(uptimeSeconds: number): string {
  const safeUptime = Number.isFinite(uptimeSeconds) ? Math.max(0, uptimeSeconds) : 0;
  return [
    '# HELP flowforge_web_process_up Whether the FlowForge Web process is serving metrics.',
    '# TYPE flowforge_web_process_up gauge',
    'flowforge_web_process_up 1',
    '# HELP flowforge_web_process_uptime_seconds Time since the Web Node.js process started.',
    '# TYPE flowforge_web_process_uptime_seconds gauge',
    `flowforge_web_process_uptime_seconds ${safeUptime.toFixed(3)}`,
    '',
  ].join('\n');
}
