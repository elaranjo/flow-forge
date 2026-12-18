import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const MANIFEST_VERSION = 2;
const MANIFEST_AAD = Buffer.from('flowforge/privacy-restore-suppression/v2', 'utf8');

export interface PrivacyRestoreSuppressionSource {
  sourceKey: string;
  action: 'DELETE' | 'ANONYMIZE';
}

export interface PrivacyRestoreSuppressionRecord {
  protocol: string;
  tenantId: string;
  subjectUserId: string | null;
  scope: 'SELF' | 'TENANT';
  retentionPolicyVersion: string;
  retentionPolicyApprovalReference: string;
  sources: PrivacyRestoreSuppressionSource[];
}

export interface PrivacyRestoreRetentionHold {
  protocol: string;
  idempotencyKey: string;
  tenantId: string;
  requesterUserId: string;
  subjectUserId: string | null;
  scope: 'SELF' | 'TENANT';
  identityMethod: string;
  identityVerifiedAt: string;
  requestedAt: string;
  retentionPolicyVersion: string;
  retentionPolicyApprovalReference: string;
  sourceKey: string;
  action: string;
  reasonCode: string;
  exceptionOwner: string;
  exceptionDueAt: string;
  evidenceReference: string;
}

export interface PrivacyRestoreSuppressionManifest {
  version: 2;
  generatedAt: string;
  records: PrivacyRestoreSuppressionRecord[];
  activeRetentionHolds: PrivacyRestoreRetentionHold[];
}

function parseKey(key: string): Buffer {
  const normalized = key.trim();
  if (!/^[a-f\d]{64}$/i.test(normalized)) {
    throw new Error('PRIVACY_RESTORE_SUPPRESSION_KEY must be exactly 32 bytes encoded as 64 hexadecimal characters.');
  }
  return Buffer.from(normalized, 'hex');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateManifest(value: unknown): PrivacyRestoreSuppressionManifest {
  if (!isRecord(value) || value.version !== MANIFEST_VERSION || typeof value.generatedAt !== 'string'
    || !Array.isArray(value.records) || !Array.isArray(value.activeRetentionHolds)) {
    throw new Error('Unsupported or malformed privacy restore suppression manifest.');
  }

  const records = value.records.map((record): PrivacyRestoreSuppressionRecord => {
    if (!isRecord(record) || typeof record.protocol !== 'string' || typeof record.tenantId !== 'string'
      || !(record.subjectUserId === null || typeof record.subjectUserId === 'string')
      || !(record.scope === 'SELF' || record.scope === 'TENANT')
      || typeof record.retentionPolicyVersion !== 'string'
      || typeof record.retentionPolicyApprovalReference !== 'string' || !Array.isArray(record.sources)) {
      throw new Error('Manifest contains an invalid erasure record.');
    }
    if (record.scope === 'SELF' && !record.subjectUserId) throw new Error('SELF erasure record is missing its subject user.');

    const sources = record.sources.map((source): PrivacyRestoreSuppressionSource => {
      if (!isRecord(source) || typeof source.sourceKey !== 'string'
        || !(source.action === 'DELETE' || source.action === 'ANONYMIZE')) {
        throw new Error('Manifest contains an invalid erasure source.');
      }
      return { sourceKey: source.sourceKey, action: source.action };
    });
    return {
      protocol: record.protocol,
      tenantId: record.tenantId,
      subjectUserId: record.subjectUserId,
      scope: record.scope,
      retentionPolicyVersion: record.retentionPolicyVersion,
      retentionPolicyApprovalReference: record.retentionPolicyApprovalReference,
      sources,
    };
  });

  const activeRetentionHolds = value.activeRetentionHolds.map((hold): PrivacyRestoreRetentionHold => {
    if (!isRecord(hold) || typeof hold.protocol !== 'string' || typeof hold.idempotencyKey !== 'string'
      || typeof hold.tenantId !== 'string' || typeof hold.requesterUserId !== 'string'
      || !(hold.subjectUserId === null || typeof hold.subjectUserId === 'string')
      || !(hold.scope === 'SELF' || hold.scope === 'TENANT')
      || typeof hold.identityMethod !== 'string' || typeof hold.identityVerifiedAt !== 'string'
      || typeof hold.requestedAt !== 'string' || typeof hold.retentionPolicyVersion !== 'string'
      || typeof hold.retentionPolicyApprovalReference !== 'string' || typeof hold.sourceKey !== 'string'
      || !(hold.action === 'DELETE' || hold.action === 'ANONYMIZE' || hold.action === 'PROVIDER_REQUEST' || hold.action === 'NOT_APPLICABLE')
      || typeof hold.reasonCode !== 'string'
      || typeof hold.exceptionOwner !== 'string' || typeof hold.exceptionDueAt !== 'string'
      || typeof hold.evidenceReference !== 'string') {
      throw new Error('Manifest contains an invalid active retention hold.');
    }
    if (hold.scope === 'SELF' && !hold.subjectUserId) throw new Error('SELF retention hold is missing its subject user.');
    if (Number.isNaN(Date.parse(hold.exceptionDueAt)) || Number.isNaN(Date.parse(hold.identityVerifiedAt)) || Number.isNaN(Date.parse(hold.requestedAt))) {
      throw new Error('Manifest contains an invalid retention hold timestamp.');
    }
    return hold as unknown as PrivacyRestoreRetentionHold;
  });

  return { version: MANIFEST_VERSION, generatedAt: value.generatedAt, records, activeRetentionHolds };
}

export function encryptPrivacyRestoreSuppressionManifest(manifest: PrivacyRestoreSuppressionManifest, key: string): string {
  const validated = validateManifest(manifest);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', parseKey(key), iv);
  cipher.setAAD(MANIFEST_AAD);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(validated), 'utf8'), cipher.final()]);
  return ['FFPS2', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.');
}

export function decryptPrivacyRestoreSuppressionManifest(payload: string, key: string): PrivacyRestoreSuppressionManifest {
  const [prefix, ivText, tagText, ciphertextText, extra] = payload.trim().split('.');
  if (prefix !== 'FFPS2' || !ivText || !tagText || !ciphertextText || extra !== undefined) {
    throw new Error('Invalid encrypted privacy restore suppression manifest.');
  }
  const iv = Buffer.from(ivText, 'base64');
  const tag = Buffer.from(tagText, 'base64');
  const ciphertext = Buffer.from(ciphertextText, 'base64');
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error('Encrypted privacy restore suppression manifest has invalid dimensions.');
  }
  const decipher = createDecipheriv('aes-256-gcm', parseKey(key), iv);
  decipher.setAAD(MANIFEST_AAD);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return validateManifest(JSON.parse(plaintext) as unknown);
}

export function createPrivacyRestoreSuppressionManifest(
  records: PrivacyRestoreSuppressionRecord[], generatedAt = new Date().toISOString(),
  activeRetentionHolds: PrivacyRestoreRetentionHold[] = [],
): PrivacyRestoreSuppressionManifest {
  return validateManifest({ version: MANIFEST_VERSION, generatedAt, records, activeRetentionHolds });
}
