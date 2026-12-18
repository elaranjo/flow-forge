import assert from 'node:assert/strict';
import test from 'node:test';
import { canPendingVerificationAccess, isEmailVerificationPending } from './auth-eligibility';

test('pending accounts can reach verification, password recovery, support, auth actions, and backend auth callbacks', () => {
  for (const pathname of [
    '/verify-email',
    '/verify-email/confirm',
    '/forgot-password',
    '/reset-password',
    '/support',
    '/support/requests',
    '/api/auth/signout',
    '/api/backend/auth/resend-verification',
  ]) {
    assert.equal(canPendingVerificationAccess(pathname), true, pathname);
  }
});

test('pending accounts are redirected away from CRM, billing, and application pages', () => {
  for (const pathname of ['/forge', '/crm/leads', '/settings/billing', '/api/trpc/crm.list']) {
    assert.equal(canPendingVerificationAccess(pathname), false, pathname);
  }
});

test('verification is required only for accounts whose enforcement flag is enabled', () => {
  assert.equal(isEmailVerificationPending({ emailVerificationRequired: true, isEmailVerified: false }), true);
  assert.equal(isEmailVerificationPending({ emailVerificationRequired: true, isEmailVerified: true }), false);
  assert.equal(isEmailVerificationPending({ emailVerificationRequired: false, isEmailVerified: false }), false);
  assert.equal(isEmailVerificationPending(undefined), false);
});
