export interface EmailConfig {
  to: string | string[];
  subject: string;
  body?: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: Array<{
    filename: string;
    content: string;
  }>;
}

export interface SendEmailResult {
  success: boolean;
  emailId?: string;
}

/**
 * Sends an email through the FlowForge API service.
 *
 * Requires `API_URL` (base URL of the API, e.g. `http://localhost:3006`) and,
 * because the `/api/workflows/actions/email` endpoint authenticates via a tenant
 * JWT (`Authorization: Bearer <jwt>`, `sub` decoded to the user's tenant), also
 * requires `WORKFLOWS_API_JWT` to be set. `tenantId` is passed in the body and
 * the controller asserts it matches the tenant resolved from the JWT.
 *
 * On a non-2xx response this activity throws instead of returning a fake success,
 * so the Temporal workflow fails/retries for real.
 */
export async function sendEmail(
  config: EmailConfig,
  tenantId?: string,
): Promise<SendEmailResult> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'sendEmail: API_URL is not configured. Set API_URL (and WORKFLOWS_API_JWT) in the worker environment.',
    );
  }

  const jwt = process.env.WORKFLOWS_API_JWT;
  if (!jwt) {
    throw new Error(
      'sendEmail: WORKFLOWS_API_JWT is not configured. A tenant JWT is required to authenticate with the email endpoint.',
    );
  }

  const response = await fetch(`${apiUrl}/api/workflows/actions/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({
      config: {
        to: config.to,
        subject: config.subject,
        ...(config.body !== undefined ? { body: config.body } : {}),
        ...(config.from !== undefined ? { from: config.from } : {}),
        ...(config.cc !== undefined ? { cc: config.cc } : {}),
        ...(config.bcc !== undefined ? { bcc: config.bcc } : {}),
        ...(config.attachments !== undefined ? { attachments: config.attachments } : {}),
      },
      tenantId,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `sendEmail: API returned ${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`,
    );
  }

  const result = (await response.json()) as SendEmailResult;
  return result;
}
