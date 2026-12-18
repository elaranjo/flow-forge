import assert from 'node:assert/strict';
import test from 'node:test';
import { getLoginFailureKind, getRegistrationNextStep, getResendFeedback, getVerificationPageState } from './auth-journey';

test('registration routes to verification with an honest delivery status', () => {
  assert.deepEqual(getRegistrationNextStep('SENT'), { deliveryFailed: false, href: '/verify-email' });
  assert.deepEqual(getRegistrationNextStep('FAILED'), { deliveryFailed: true, href: '/verify-email?delivery=failed' });
  assert.deepEqual(getRegistrationNextStep(undefined), { deliveryFailed: true, href: '/verify-email?delivery=failed' });
});

test('login distinguishes unavailable service, pending verification, bad credentials, and fallback', () => {
  assert.equal(getLoginFailureKind('service-unavailable'), 'service-unavailable');
  assert.equal(getLoginFailureKind('email-not-verified'), 'email-not-verified');
  assert.equal(getLoginFailureKind('credentials'), 'invalid-credentials');
  assert.equal(getLoginFailureKind(null, 'CredentialsSignin'), 'invalid-credentials');
  assert.equal(getLoginFailureKind('unexpected'), 'authentication-failed');
});

test('verification distinguishes success, invalid links, server failures, and network failures', () => {
  assert.equal(getVerificationPageState({ ok: true, status: 200 }), 'verified');
  assert.equal(getVerificationPageState({ ok: false, status: 400 }), 'invalid');
  assert.equal(getVerificationPageState({ ok: false, status: 503 }), 'error');
  assert.equal(getVerificationPageState(null), 'error');
});

test('resend feedback reports delivery, safe retry duration, and provider failures', () => {
  assert.deepEqual(getResendFeedback(200), { kind: 'sent' });
  assert.deepEqual(getResendFeedback(429, 121), { kind: 'rate-limited', retryAfterMinutes: 3 });
  assert.deepEqual(getResendFeedback(429, 'bad-value'), { kind: 'rate-limited', retryAfterMinutes: 1 });
  assert.deepEqual(getResendFeedback(503), { kind: 'failed' });
});
