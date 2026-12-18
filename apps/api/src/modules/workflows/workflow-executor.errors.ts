/**
 * Typed error codes surfaced by the workflow executor for unsupported node types.
 *
 * These codes are attached to node execution results (nodeResults[].error.code)
 * and to the workflow execution log so failures are distinguishable from
 * transient/network errors when consumed via tRPC.
 */
export const WORKFLOW_EXECUTOR_ERRORS = {
  CUSTOM_SCRIPT_UNSUPPORTED: 'CUSTOM_SCRIPT_UNSUPPORTED',
  CHANNEL_INSTAGRAM_UNSUPPORTED: 'CHANNEL_INSTAGRAM_UNSUPPORTED',
  NOTIFICATION_CHANNEL_UNSUPPORTED: 'NOTIFICATION_CHANNEL_UNSUPPORTED',
} as const;

export type WorkflowExecutorErrorCode =
  (typeof WORKFLOW_EXECUTOR_ERRORS)[keyof typeof WORKFLOW_EXECUTOR_ERRORS];
