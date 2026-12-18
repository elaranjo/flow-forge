export interface WebhookActivityConfig {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: any;
  timeoutMs?: number;
}

export interface WebhookActivityResult {
  success: boolean;
  status: number;
  data: any;
}

export async function executeWebhook(
  config: WebhookActivityConfig,
): Promise<WebhookActivityResult> {
  const method = config.method || 'POST';
  const timeout = config.timeoutMs || 30000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(config.headers || {}),
    };

    const response = await fetch(config.url, {
      method,
      headers,
      body: method !== 'GET' ? JSON.stringify(config.body || {}) : undefined,
      signal: controller.signal,
    });

    let responseData: any;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      responseData = await response.json().catch(() => null);
    } else {
      responseData = await response.text().catch(() => '');
    }

    if (!response.ok) {
      throw new Error(`Webhook call failed with status ${response.status}: ${JSON.stringify(responseData)}`);
    }

    return {
      success: true,
      status: response.status,
      data: responseData,
    };
  } finally {
    clearTimeout(timer);
  }
}
