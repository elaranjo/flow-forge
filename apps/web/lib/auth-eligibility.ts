export interface EmailVerificationState {
  emailVerificationRequired?: boolean;
  isEmailVerified?: boolean;
}

const pendingAccountRoutePrefixes = [
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/api/auth',
  '/api/backend',
  '/support',
] as const;

export function isEmailVerificationPending(user: EmailVerificationState | null | undefined): boolean {
  return Boolean(user?.emailVerificationRequired && !user.isEmailVerified);
}

export function canPendingVerificationAccess(pathname: string): boolean {
  return pendingAccountRoutePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
