export interface ActionActivityConfig {
  actionType: string;
  payload: any;
  tenantId?: string;
}

export interface ActionActivityResult {
  success: boolean;
  data: any;
}

export async function executeCrmAction(
  config: ActionActivityConfig,
): Promise<ActionActivityResult> {
  const apiUrl = process.env.API_URL || 'http://localhost:3006';
  const jwt = process.env.WORKFLOWS_API_JWT;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (jwt) {
    headers['Authorization'] = `Bearer ${jwt}`;
  }

  const response = await fetch(`${apiUrl}/api/workflows/actions/crm`, {
    method: 'POST',
    headers,
    body: JSON.stringify(config),
  });

  if (!response.ok) {
    // If action endpoint is optional/stubbed, return success flag
    const text = await response.text().catch(() => '');
    return {
      success: false,
      data: { status: response.status, error: text },
    };
  }

  const data = await response.json().catch(() => ({}));
  return {
    success: true,
    data,
  };
}
