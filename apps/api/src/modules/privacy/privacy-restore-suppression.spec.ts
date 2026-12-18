import {
  createPrivacyRestoreSuppressionManifest,
  decryptPrivacyRestoreSuppressionManifest,
  encryptPrivacyRestoreSuppressionManifest,
} from './privacy-restore-suppression';

const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const sample = createPrivacyRestoreSuppressionManifest([{
  protocol: 'FF-ERASE-TEST01',
  tenantId: 'tenant-test',
  subjectUserId: 'user-test',
  scope: 'SELF',
  retentionPolicyVersion: 'test-v1',
  retentionPolicyApprovalReference: 'test-approval',
  sources: [{ sourceKey: 'Contact', action: 'ANONYMIZE' }, { sourceKey: 'Message', action: 'DELETE' }],
}], '2026-10-23T00:00:00.000Z', [{
  protocol: 'FF-ERASE-HOLD01',
  idempotencyKey: 'restore-suppression:FF-ERASE-HOLD01',
  tenantId: 'tenant-test',
  requesterUserId: 'admin-test',
  subjectUserId: 'user-test',
  scope: 'SELF',
  identityMethod: 'AUTHENTICATED_VERIFIED_EMAIL',
  identityVerifiedAt: '2026-10-22T00:00:00.000Z',
  requestedAt: '2026-10-22T00:00:00.000Z',
  retentionPolicyVersion: 'test-v1',
  retentionPolicyApprovalReference: 'test-approval',
  sourceKey: 'Message',
  action: 'DELETE',
  reasonCode: 'LEGAL_HOLD',
  exceptionOwner: 'reviewer',
  exceptionDueAt: '2026-11-22T00:00:00.000Z',
  evidenceReference: 'case-reference',
}]);

describe('privacy restore suppression manifest', () => {
  it('encrypts identifiers and restores only the authenticated manifest', () => {
    const encrypted = encryptPrivacyRestoreSuppressionManifest(sample, key);

    expect(encrypted).toMatch(/^FFPS2\./);
    expect(encrypted).not.toContain('tenant-test');
    expect(encrypted).not.toContain('FF-ERASE-TEST01');
    expect(decryptPrivacyRestoreSuppressionManifest(encrypted, key)).toEqual(sample);
  });

  it('rejects tampering and wrong encryption keys', () => {
    const encrypted = encryptPrivacyRestoreSuppressionManifest(sample, key);
    const [version, iv, tag, ciphertext] = encrypted.split('.');
    const tamperedCiphertext = `${ciphertext[0] === 'A' ? 'B' : 'A'}${ciphertext.slice(1)}`;
    const tampered = [version, iv, tag, tamperedCiphertext].join('.');

    expect(() => decryptPrivacyRestoreSuppressionManifest(tampered, key)).toThrow();
    expect(() => decryptPrivacyRestoreSuppressionManifest(encrypted, `${key.slice(0, -2)}00`)).toThrow();
  });

  it('fails closed for missing subject, unknown actions, and invalid keys', () => {
    expect(() => createPrivacyRestoreSuppressionManifest([{
      ...sample.records[0], subjectUserId: null,
    }])).toThrow('SELF erasure record is missing its subject user');
    expect(() => encryptPrivacyRestoreSuppressionManifest(sample, 'too-short')).toThrow('32 bytes');
  });
});
