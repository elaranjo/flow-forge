export interface TaskConfig {
  title: string;
  description?: string;
  status?: string;
  dueDate?: string;
  assignee?: string;
  leadId?: string;
  dealId?: string;
}

export interface CreateTaskResult {
  success: boolean;
  taskId?: string;
}

export async function createTask(
  config: TaskConfig,
  tenantId?: string,
): Promise<CreateTaskResult> {
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    throw new Error(
      'createTask: API_URL is not configured. Set API_URL (and WORKFLOWS_API_JWT) in the worker environment.',
    );
  }

  const jwt = process.env.WORKFLOWS_API_JWT;
  if (!jwt) {
    throw new Error(
      'createTask: WORKFLOWS_API_JWT is not configured. A tenant JWT is required to authenticate with the task endpoint.',
    );
  }

  const response = await fetch(`${apiUrl}/api/workflows/actions/task`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({
      config: {
        title: config.title,
        ...(config.description !== undefined ? { description: config.description } : {}),
        ...(config.status !== undefined ? { status: config.status } : {}),
        ...(config.dueDate !== undefined ? { dueDate: config.dueDate } : {}),
        ...(config.assignee !== undefined ? { assignee: config.assignee } : {}),
        ...(config.leadId !== undefined ? { leadId: config.leadId } : {}),
        ...(config.dealId !== undefined ? { dealId: config.dealId } : {}),
      },
      tenantId,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `createTask: API returned ${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`,
    );
  }

  const result = (await response.json()) as CreateTaskResult;
  return result;
}
