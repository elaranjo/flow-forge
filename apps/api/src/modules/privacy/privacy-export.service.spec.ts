import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrivacyRequestScope } from '@prisma/client';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { PrivacyExportService } from './privacy-export.service';
import { EncryptionService } from '../security/encryption.service';
import { getPrivacyExportModelNames } from './privacy-export-scope';

function createPrismaMock() {
  const transaction = {
    privacyExportRequest: { create: jest.fn().mockResolvedValue({ id: 'request-1', protocol: 'FF-PRIV-ABC123', scope: 'SELF', status: 'RECEIVED', requestedAt: new Date() }) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    user: { findFirst: jest.fn() },
    privacyExportRequest: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  return { prisma, transaction };
}

describe('PrivacyExportService', () => {
  it('removes expired export artifacts and audits only a successful cleanup', async () => {
    const expiredAt = new Date('2026-10-21T12:00:00.000Z');
    const prisma = {
      privacyExportRequest: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'request-1', protocol: 'FF-PRIV-ABC123', tenantId: 'tenant-1',
          requesterUserId: 'user-1', artifactExpiresAt: expiredAt,
        }]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await service.processQueuedRequests();

    expect(prisma.privacyExportRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { artifactExpiresAt: { lte: expect.any(Date) }, artifactCiphertext: { not: null } },
      take: 100,
    }));
    expect(prisma.privacyExportRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'request-1', artifactExpiresAt: { lte: expect.any(Date) }, artifactCiphertext: { not: null } },
      data: expect.objectContaining({
        artifactCiphertext: null,
        artifactSha256: null,
        artifactSizeBytes: null,
        artifactMimeType: null,
      }),
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: 'tenant-1',
        userId: 'user-1',
        action: 'privacy.export.expired',
        entityType: 'PrivacyExportRequest',
        entityId: 'request-1',
      }),
    }));
    expect(prisma.privacyExportRequest.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.privacyExportRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: [{ status: 'QUEUED' }, { status: 'PROCESSING', processingLeaseUntil: { lt: expect.any(Date) } }] },
    }));
  });

  it('does not emit an expiration audit when a concurrent cleanup already removed the artifact', async () => {
    const prisma = {
      privacyExportRequest: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'request-1', protocol: 'FF-PRIV-ABC123', tenantId: 'tenant-1',
          requesterUserId: 'user-1', artifactExpiresAt: new Date('2026-10-21T12:00:00.000Z'),
        }]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await service.processQueuedRequests();

    expect(prisma.privacyExportRequest.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('creates a self-scoped request only for the authenticated verified user and audits it', async () => {
    const { prisma, transaction } = createPrismaMock();
    prisma.user.findFirst.mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER', emailVerified: new Date() });
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await service.createRequest({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' }, PrivacyRequestScope.SELF);

    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'user-1', tenantId: 'tenant-1' } }));
    expect(transaction.privacyExportRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId: 'tenant-1', requesterUserId: 'user-1', subjectUserId: 'user-1', scope: 'SELF', identityMethod: 'AUTHENTICATED_VERIFIED_EMAIL' }),
    }));
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId: 'tenant-1', userId: 'user-1', action: 'privacy.export.requested', gdprRelevant: true }),
    }));
  });

  it('requires an administrator for a tenant-wide export', async () => {
    const { prisma, transaction } = createPrismaMock();
    prisma.user.findFirst.mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER', emailVerified: new Date() });
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await expect(service.createRequest({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' }, PrivacyRequestScope.TENANT))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.privacyExportRequest.create).not.toHaveBeenCalled();
  });

  it('allows a verified administrator to request only the tenant from the current session', async () => {
    const { prisma, transaction } = createPrismaMock();
    prisma.user.findFirst.mockResolvedValue({ id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN', emailVerified: new Date() });
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await service.createRequest({ id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' }, PrivacyRequestScope.TENANT);

    expect(transaction.privacyExportRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId: 'tenant-1', requesterUserId: 'admin-1', subjectUserId: null, scope: 'TENANT' }),
    }));
  });

  it('rejects a session whose user no longer belongs to its claimed tenant', async () => {
    const { prisma, transaction } = createPrismaMock();
    prisma.user.findFirst.mockResolvedValue(null);
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await expect(service.createRequest({ id: 'user-1', tenantId: 'tenant-other', role: 'ADMIN' }, PrivacyRequestScope.TENANT))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.privacyExportRequest.create).not.toHaveBeenCalled();
  });

  it('rejects sessions without a tenant before running any database query', async () => {
    const { prisma, transaction } = createPrismaMock();
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await expect(service.createRequest({ id: 'user-1', tenantId: '', role: 'ADMIN' }, PrivacyRequestScope.TENANT))
      .rejects.toThrow('tenant válidos');
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(transaction.privacyExportRequest.create).not.toHaveBeenCalled();
  });

  it('rejects unverified identities without creating a request', async () => {
    const { prisma, transaction } = createPrismaMock();
    prisma.user.findFirst.mockResolvedValue({ id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN', emailVerified: null });
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await expect(service.createRequest({ id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN' }, PrivacyRequestScope.TENANT))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.privacyExportRequest.create).not.toHaveBeenCalled();
  });

  it('lists requests within the authenticated tenant and requester scope', async () => {
    const { prisma } = createPrismaMock();
    const service = new PrivacyExportService(prisma as any, {} as EncryptionService);

    await service.listOwnRequests({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' });

    expect(prisma.privacyExportRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', requesterUserId: 'user-1' },
    }));
  });

  it('creates an encrypted partial artifact whose sample rows match the tenant and subject query', async () => {
    const sampleUser = { id: 'user-1', tenantId: 'tenant-1', email: 'person@example.test', passwordHash: 'must-not-export' };
    let candidateReturned = false;
    let storedArtifact: Record<string, unknown> | undefined;
    const models = Object.fromEntries(getPrivacyExportModelNames().map((model) => {
      const delegateName = `${model[0].toLowerCase()}${model.slice(1)}`;
      return [delegateName, { findMany: jest.fn(async (args: { select: Record<string, boolean> }) => model === 'User'
        ? [Object.fromEntries(Object.keys(args.select).filter((key) => key in sampleUser).map((key) => [key, sampleUser[key as keyof typeof sampleUser]]))]
        : []) }];
    }));
    const request = {
      id: 'request-1', protocol: 'FF-PRIV-ABC123', tenantId: 'tenant-1', requesterUserId: 'user-1',
      subjectUserId: 'user-1', scope: 'SELF', status: 'PROCESSING',
    };
    const prisma = {
      ...models,
      privacyExportRequest: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(async () => {
          if (candidateReturned) return null;
          candidateReturned = true;
          return { id: request.id };
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(request),
        update: jest.fn(async (input: { data: Record<string, unknown> }) => { storedArtifact = input.data; return {}; }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn(async (callback: (tx: unknown) => Promise<unknown>) => callback({
        privacyExportRequest: { update: jest.fn(async (input: { data: Record<string, unknown> }) => { storedArtifact = input.data; return {}; }) },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      })),
    };
    const encryption = {
      encrypt: jest.fn((value: string) => `cipher:${value}`),
      decrypt: jest.fn((value: string) => value.replace(/^cipher:/, '')),
    };
    const service = new PrivacyExportService(prisma as any, encryption as any);

    await service.processQueuedRequests();

    expect(storedArtifact).toMatchObject({ status: 'PARTIAL', artifactMimeType: 'application/gzip', artifactSizeBytes: expect.any(Number) });
    expect(encryption.encrypt).toHaveBeenCalledTimes(1);
    const ciphertext = storedArtifact?.artifactCiphertext as string;
    const payload = JSON.parse(gunzipSync(Buffer.from(encryption.decrypt(ciphertext), 'base64')).toString('utf8')) as {
      manifest: { sources: Array<{ model: string; rowCount: number }>; totalRows: number; exclusions: unknown[] };
      data: { User: Array<Record<string, unknown>> };
    };
    expect(payload.manifest.sources).toContainEqual(expect.objectContaining({ model: 'User', rowCount: 1 }));
    expect(payload.manifest.totalRows).toBe(1);
    expect(payload.data.User[0]).toMatchObject({ id: 'user-1', tenantId: 'tenant-1', email: 'person@example.test' });
    expect(payload.data.User[0]).not.toHaveProperty('passwordHash');
    expect(models.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { AND: [{ tenantId: 'tenant-1' }, { id: 'user-1' }] } }));
  });

  it('requires the original requester and tenant for unexpired downloads, then rejects an expired link', async () => {
    const compressed = gzipSync(Buffer.from('{"manifest":{},"data":{}}'));
    const ciphertext = `cipher:${compressed.toString('base64')}`;
    const record = {
      id: 'request-1', tenantId: 'tenant-1', requesterUserId: 'user-1', protocol: 'FF-PRIV-ABC123',
      artifactCiphertext: ciphertext, artifactSha256: createHash('sha256').update(compressed).digest('hex'),
      artifactExpiresAt: new Date(Date.now() + 60_000),
    };
    const prisma = {
      privacyExportRequest: { findFirst: jest.fn(({ where }: { where: { tenantId: string; requesterUserId: string } }) =>
        where.tenantId === record.tenantId && where.requesterUserId === record.requesterUserId ? Promise.resolve(record) : Promise.resolve(null)) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new PrivacyExportService(prisma as any, {
      decrypt: jest.fn((value: string) => value.replace(/^cipher:/, '')),
    } as any);

    await expect(service.download({ id: 'other-user', tenantId: 'tenant-1', role: 'MEMBER' }, record.protocol))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    prisma.privacyExportRequest.findFirst.mockResolvedValueOnce(record);
    const result = await service.download({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' }, record.protocol);
    expect(result.buffer.equals(compressed)).toBe(true);
    expect(prisma.privacyExportRequest.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { protocol: record.protocol, tenantId: 'tenant-1', requesterUserId: 'user-1' },
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);

    prisma.privacyExportRequest.findFirst.mockResolvedValueOnce({ ...record, artifactExpiresAt: new Date(Date.now() - 60_000) });
    await expect(service.download({ id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' }, record.protocol))
      .rejects.toBeInstanceOf(NotFoundException);
  });
});
