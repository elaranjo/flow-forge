export interface NotificationConfig {
  type?: string;
  title?: string;
  message?: string;
  channel?: string;
  priority?: string;
  recipients?: string[];
}

export interface SendNotificationResult {
  success: boolean;
  notificationId?: string;
}

export async function sendNotification(
  config: NotificationConfig,
  tenantId?: string,
): Promise<SendNotificationResult> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'sendNotification: API_URL is not configured. Set API_URL (and WORKFLOWS_API_JWT) in the worker environment.',
    );
  }

  const jwt = process.env.WORKFLOWS_API_JWT;
  if (!jwt) {
    throw new Error(
      'sendNotification: WORKFLOWS_API_JWT is not configured. A tenant JWT is required to authenticate with the notification endpoint.',
    );
  }

  const response = await fetch(`${apiUrl}/api/workflows/actions/notification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({
      config: {
        ...(config.type !== undefined ? { type: config.type } : {}),
        ...(config.title !== undefined ? { title: config.title } : {}),
        ...(config.message !== undefined ? { message: config.message } : {}),
        ...(config.channel !== undefined ? { channel: config.channel } : {}),
        ...(config.priority !== undefined ? { priority: config.priority } : {}),
        ...(config.recipients !== undefined ? { recipients: config.recipients } : {}),
      },
      tenantId,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `sendNotification: API returned ${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`,
    );
  }

  const result = (await response.json()) as SendNotificationResult;
  return result;
}
