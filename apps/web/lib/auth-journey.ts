export type LoginFailureKind = 'service-unavailable' | 'email-not-verified' | 'invalid-credentials' | 'authentication-failed';
export type VerificationPageState = 'pending' | 'verified' | 'invalid' | 'error';
export type ResendFeedback = { kind: 'sent' | 'rate-limited' | 'failed'; retryAfterMinutes?: number };

export function getRegistrationNextStep(emailDelivery: string | null | undefined): { deliveryFailed: boolean; href: string } {
  const deliveryFailed = emailDelivery !== 'SENT';
  return { deliveryFailed, href: deliveryFailed ? '/verify-email?delivery=failed' : '/verify-email' };
}

export function getLoginFailureKind(code?: string | null, error?: string | null): LoginFailureKind {
  if (code === 'service-unavailable') return 'service-unavailable';
  if (code === 'email-not-verified') return 'email-not-verified';
  if (code === 'credentials' || error === 'CredentialsSignin') return 'invalid-credentials';
  return 'authentication-failed';
}

export function getVerificationPageState(response: { ok: boolean; status: number } | null): VerificationPageState {
  if (!response) return 'error';
  if (response.ok) return 'verified';
  return response.status >= 500 ? 'error' : 'invalid';
}

export function getResendFeedback(status: number, retryAfterSeconds?: unknown): ResendFeedback {
  if (status >= 200 && status < 300) return { kind: 'sent' };
  if (status !== 429) return { kind: 'failed' };
  const seconds = typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
    ? retryAfterSeconds
    : 60;
  return { kind: 'rate-limited', retryAfterMinutes: Math.max(1, Math.ceil(seconds / 60)) };
}
