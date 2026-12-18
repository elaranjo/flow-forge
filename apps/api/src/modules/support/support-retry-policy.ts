export interface ConfiguredSupportRetryPolicy {
  kind: 'configured';
  version: string;
  delaysMinutes: number[];
}

export interface UnavailableSupportRetryPolicy {
  kind: 'unavailable';
  errorCode: 'SUPPORT_RETRY_POLICY_NOT_APPROVED' | 'SUPPORT_RETRY_POLICY_INVALID';
}

export type SupportRetryPolicy = ConfiguredSupportRetryPolicy | UnavailableSupportRetryPolicy;

export function resolveSupportRetryPolicy(
  env: NodeJS.ProcessEnv = process.env,
): SupportRetryPolicy {
  if (env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED !== 'true') {
    return { kind: 'unavailable', errorCode: 'SUPPORT_RETRY_POLICY_NOT_APPROVED' };
  }

  const version = env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION?.trim();
  const rawDelays = env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES?.trim();
  if (!version || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(version)
    || !rawDelays || !/^[1-9]\d*(,[1-9]\d*)*$/.test(rawDelays)) {
    return { kind: 'unavailable', errorCode: 'SUPPORT_RETRY_POLICY_INVALID' };
  }

  const delaysMinutes = rawDelays.split(',').map(Number);
  if (delaysMinutes.some((delay) => !Number.isSafeInteger(delay) || !Number.isSafeInteger(delay * 60_000))) {
    return { kind: 'unavailable', errorCode: 'SUPPORT_RETRY_POLICY_INVALID' };
  }

  return { kind: 'configured', version, delaysMinutes };
}
