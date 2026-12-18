export async function log(message: string, context?: Record<string, unknown>) {
  console.log(`[Workflow Log] ${message}`, context ?? {});
  return true;
}
