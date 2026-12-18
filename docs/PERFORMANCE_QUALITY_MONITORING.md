# Performance & Quality Monitoring

This repository now includes a baseline monitoring stack for code quality and runtime/frontend performance.

## Quality Monitoring (Repository)

Run the full quality suite:

```bash
pnpm monitor:quality
```

Run only the dependency security audit:

```bash
pnpm monitor:quality:security
```

Audit behavior is configured in `audit-ci.json` and currently fails on `high` and `critical` vulnerabilities.

## API Runtime Performance Monitoring

The API exposes Prometheus-compatible metrics at:

```bash
GET /metrics
```

Implemented metrics include:

- `flowforge_api_http_requests_total`
- `flowforge_api_http_request_duration_seconds`
- default Node.js/process metrics from `prom-client` (prefixed with `flowforge_api_`)

Local example:

```bash
curl -s http://localhost:3001/metrics
```

## Frontend Performance Monitoring

### Web app (`apps/web`)

Generates Next.js bundle reports:

```bash
pnpm monitor:perf:web
```

Report output:

- `apps/web/.next/analyze/*`

### Site app (`apps/site`)

Generates Vite/Rollup bundle treemap report:

```bash
pnpm monitor:perf:site
```

Report output:

- `apps/site/dist/stats.html`

## Combined Performance Monitoring

```bash
pnpm monitor:perf
```

## CI Automation

Workflow:

- `.github/workflows/quality-performance.yml`

It runs:

1. Lint + tests + dependency audit
2. Web/site bundle analysis
3. Artifact upload for bundle reports

The workflow is currently configured as non-blocking (`continue-on-error`) to monitor signals without interrupting deploy pipelines while legacy issues are being addressed.
