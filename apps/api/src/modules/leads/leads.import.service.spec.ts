import { BadRequestException } from '@nestjs/common';
import { LeadImportBatchStatus } from '@prisma/client';
import { LeadImportService } from './leads.import.service';

describe('LeadImportService.createPreview', () => {
  const tenant = { id: 'tenant-1', plan: 'PRO' };
  let prisma: any;
  let createdBatchData: any;
  let service: LeadImportService;

  beforeEach(() => {
    createdBatchData = null;
    prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue(tenant) },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }) },
      customFieldDefinition: { findMany: jest.fn().mockResolvedValue([]) },
      lead: { findMany: jest.fn().mockResolvedValue([]) },
      leadConversionEvent: { findMany: jest.fn().mockResolvedValue([]) },
      leadMergeService: { merge: jest.fn() },
      leadImportBatch: { findUnique: jest.fn().mockResolvedValue(null), deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      leadImportRow: { update: jest.fn().mockResolvedValue({}), deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      $transaction: jest.fn(async (callback: (tx: any) => Promise<unknown>) => callback({
        leadImportBatch: {
          create: jest.fn(async ({ data }: any) => {
            createdBatchData = data;
            return {
              id: 'batch-1',
              status: 'PREVIEW_READY',
              expiresAt: data.expiresAt,
              rows: data.rows.createMany.data.map((row: any, index: number) => ({ ...row, id: `row-${index + 1}` })),
            };
          }),
        },
      })),
    };
    service = new LeadImportService(prisma, { merge: jest.fn() } as any, { resolveOwner: jest.fn(async (_tx, _tenantId, ownerId) => ({ ownerId: ownerId ?? null, automaticallyAssigned: false })), validateOwner: jest.fn(), runAtomically: jest.fn((work) => prisma.$transaction(work)) } as any);
  });

  it('reconciles imported lead cohorts and owner denominators without treating updates or CSV states as conversions', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo' });
    prisma.lead.findMany.mockResolvedValue([
      { id: 'lead-created-assigned', createdAt: new Date('2024-01-15T15:00:00.000Z'), ownerId: 'owner-1' },
      { id: 'lead-created-unassigned', createdAt: new Date('2024-02-01T01:00:00.000Z'), ownerId: null },
      { id: 'lead-existing', createdAt: new Date('2020-01-01T12:00:00.000Z'), ownerId: 'owner-2' },
    ]);
    prisma.leadConversionEvent.findMany.mockResolvedValue([
      { leadId: 'lead-created-assigned', convertedAt: new Date('2024-01-20T15:00:00.000Z') },
      { leadId: 'lead-existing', convertedAt: new Date('2021-01-20T15:00:00.000Z') },
    ]);
    const impact = await (service as any).buildImportImpact('tenant-1', [
      { status: 'APPLIED', decision: 'CREATE', leadId: 'lead-created-assigned', ownerId: 'owner-1' },
      { status: 'APPLIED', decision: 'CREATE', leadId: 'lead-created-unassigned', ownerId: null },
      { status: 'APPLIED', decision: 'UPDATE', leadId: 'lead-existing', ownerId: 'owner-2' },
      { status: 'APPLIED', decision: 'MERGE', leadId: 'lead-existing', ownerId: 'owner-2' },
      { status: 'APPLIED', decision: 'IGNORE' },
      { status: 'FAILED', decision: 'CREATE' },
    ]);

    expect(impact).toMatchObject({
      timezone: 'America/Sao_Paulo',
      leadConversion: {
        includedInTotalLeads: 2,
        excludedImportRows: 4,
        byCreationPeriod: [{ period: '2024-01', created: 2, converted: 1 }],
      },
      ownerPerformance: {
        assignedLeadCount: 1,
        withoutOwner: 1,
        byOwnerId: [{ ownerId: 'owner-1', leadCount: 1 }],
      },
      updatedOrMergedExistingLeads: 2,
    });
    expect(prisma.lead.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', id: { in: expect.arrayContaining(['lead-created-assigned', 'lead-created-unassigned']) } } }));
    expect(prisma.leadConversionEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', leadId: { in: expect.any(Array) } } }));
  });

  it('normalizes mapped values and stages a preview without writing leads', async () => {
    const preview = await service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from('Nome,E-mail\nAna, ANA@example.com '),
      mapping: { Nome: 'name', 'E-mail': 'email' },
      idempotencyKey: 'request-1',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    });

    expect(preview).toMatchObject({ batchId: 'batch-1', totalRows: 1, validRows: 1, invalidRows: 0 });
    expect(preview.rows[0].id).toBe('row-1');
    expect(preview.rows[0].mappedValues).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
    expect(createdBatchData).toMatchObject({ tenantId: 'tenant-1', createdById: 'user-1', status: 'PREVIEW_READY' });
    expect(prisma.lead.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.lead).not.toHaveProperty('create');
    expect(prisma.leadImportBatch.deleteMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        expiresAt: { lt: expect.any(Date) },
        status: { in: [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.EXPIRED] },
      },
    }));
    expect(prisma.lead).not.toHaveProperty('deleteMany');
  });

  it('stages invalid rows with a row-level error and does not apply them', async () => {
    const preview = await service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from('Name,Email\nA,invalid-email'),
      mapping: { Name: 'name', Email: 'email' },
      idempotencyKey: 'request-2',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    });

    expect(preview).toMatchObject({ totalRows: 1, validRows: 0, invalidRows: 1 });
    expect(preview.rows[0]).toMatchObject({ status: 'INVALID', error: expect.stringContaining('E-mail inválido') });
  });

  it('detects semicolon delimiters and trims header names', async () => {
    const preview = await service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from(' Nome ; E-mail \nAna;ana@example.com'),
      mapping: { Nome: 'name', 'E-mail': 'email' },
      idempotencyKey: 'request-semicolon',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    });

    expect(preview.rows[0].mappedValues).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
  });

  it('marks exact normalized email matches within the tenant for explicit resolution', async () => {
    prisma.lead.findMany.mockResolvedValueOnce([{ id: 'existing-1', name: 'Ana', email: 'ANA@example.com', company: 'Acme' }]);
    const preview = await service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from('Name,Email,Company\nAna, ana@example.com ,Acme'),
      mapping: { Name: 'name', Email: 'email', Company: 'company' },
      idempotencyKey: 'request-email-duplicate',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    });

    expect(preview.rows[0].candidates[0]).toMatchObject({ id: 'existing-1', name: 'Ana', email: 'ANA@example.com', company: 'Acme', match: 'EMAIL' });
    expect(createdBatchData.rows.createMany.data[0].candidateLeadId).toBe('existing-1');
    expect(prisma.lead.findMany.mock.calls[0][0].where.tenantId).toBe('tenant-1');
  });

  it('signals name and company matches without selecting or merging automatically', async () => {
    prisma.lead.findMany.mockResolvedValueOnce([{ id: 'existing-2', name: 'Ana', email: null, company: 'Acme' }]);
    const preview = await service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from('Name,Company\nana,ACME'),
      mapping: { Name: 'name', Company: 'company' },
      idempotencyKey: 'request-ambiguous-duplicate',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    });

    expect(preview.rows[0].candidates[0]).toMatchObject({ id: 'existing-2', match: 'NAME_COMPANY' });
    expect(createdBatchData.rows.createMany.data[0].candidateLeadId).toBeUndefined();
  });

  it('rejects a CSV with mismatched column counts before creating a batch', async () => {
    await expect(service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from('Name,Email\nAna,ana@example.com,extra'),
      mapping: { Name: 'name', Email: 'email' },
      idempotencyKey: 'request-3',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    })).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects duplicate normalized headers before creating a batch', async () => {
    await expect(service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: Buffer.from('Name, Name\nAna,Beatriz'),
      mapping: { Name: 'name' },
      idempotencyKey: 'request-duplicate-header',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    })).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns the existing preview when the idempotency key and file content match', async () => {
    const csv = Buffer.from('Name,Email\nAna,ana@example.com');
    const hash = require('node:crypto').createHash('sha256').update(csv).digest('hex');
    prisma.leadImportBatch.findUnique.mockResolvedValueOnce({
      id: 'existing-batch',
      contentHash: hash,
      status: 'PREVIEW_READY',
      expiresAt: new Date('2026-10-08T00:00:00.000Z'),
      rows: [{ id: 'existing-row-1', lineNumber: 2, sourceValues: { Name: 'Ana', Email: 'ana@example.com' }, mappedValues: { name: 'Ana', email: 'ana@example.com' }, status: 'READY', error: null }],
    });

    const preview = await service.createPreview({
      fileName: 'leads.csv',
      fileBuffer: csv,
      mapping: { Name: 'name', Email: 'email' },
      idempotencyKey: 'request-4',
      tenantId: 'tenant-1',
      userId: 'user-1',
      isRoot: false,
    });

    expect(preview.batchId).toBe('existing-batch');
    expect(preview.rows[0].id).toBe('existing-row-1');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('accepts the configured row limit boundary and caps staging retention at 720 hours', async () => {
    const oldRows = process.env.LEAD_IMPORT_MAX_ROWS;
    const oldTtl = process.env.LEAD_IMPORT_STAGING_TTL_HOURS;
    process.env.LEAD_IMPORT_MAX_ROWS = '1';
    process.env.LEAD_IMPORT_STAGING_TTL_HOURS = '9999';
    const startedAt = Date.now();
    try {
      const preview = await service.createPreview({
        fileName: 'one-row.csv', fileBuffer: Buffer.from('Name\nAna'), mapping: { Name: 'name' },
        idempotencyKey: 'row-limit-boundary', tenantId: 'tenant-1', userId: 'user-1', isRoot: false,
      });
      expect(preview.totalRows).toBe(1);
      expect(preview.expiresAt.getTime()).toBeLessThanOrEqual(startedAt + 720 * 60 * 60 * 1000 + 5000);
    } finally {
      if (oldRows === undefined) delete process.env.LEAD_IMPORT_MAX_ROWS;
      else process.env.LEAD_IMPORT_MAX_ROWS = oldRows;
      if (oldTtl === undefined) delete process.env.LEAD_IMPORT_STAGING_TTL_HOURS;
      else process.env.LEAD_IMPORT_STAGING_TTL_HOURS = oldTtl;
    }
  });

  it('expires only staging batches and never deletes CRM leads', async () => {
    prisma.leadImportBatch.deleteMany.mockResolvedValue({ count: 3 });
    await expect(service.cleanupExpiredStaging()).resolves.toBe(3);
    expect(prisma.leadImportBatch.deleteMany).toHaveBeenCalledWith({
      where: {
        expiresAt: { lt: expect.any(Date) },
        status: { in: [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.EXPIRED] },
      },
    });
    expect(prisma.lead).not.toHaveProperty('deleteMany');
  });

  it('rejects rows above the configured limit before persisting staging', async () => {
    const oldRows = process.env.LEAD_IMPORT_MAX_ROWS;
    process.env.LEAD_IMPORT_MAX_ROWS = '1';
    try {
      await expect(service.createPreview({
        fileName: 'two-rows.csv', fileBuffer: Buffer.from('Name\nAna\nBia'), mapping: { Name: 'name' },
        idempotencyKey: 'row-limit-over', tenantId: 'tenant-1', userId: 'user-1', isRoot: false,
      })).rejects.toThrow('excede o limite configurado de 1 linhas');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    } finally {
      if (oldRows === undefined) delete process.env.LEAD_IMPORT_MAX_ROWS;
      else process.env.LEAD_IMPORT_MAX_ROWS = oldRows;
    }
  });

  it('records an explicit ignore decision and returns the persisted result after a repeated confirmation', async () => {
    const batch = {
      id: 'batch-confirm', tenantId: 'tenant-1', status: 'PREVIEW_READY', expiresAt: new Date(Date.now() + 60_000),
      rows: [{ id: 'row-1', lineNumber: 2, status: 'READY', mappedValues: { name: 'Ana' }, candidateLeadId: null, result: { candidates: [] }, error: null }],
    };
    prisma.leadImportBatch.findFirst = jest.fn().mockResolvedValueOnce(batch).mockResolvedValueOnce({ ...batch, status: 'COMPLETED', result: { ignored: 1 } });
    prisma.leadImportBatch.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.leadImportBatch.update = jest.fn().mockResolvedValue({});

    const result = await service.confirmImport({ batchId: batch.id, decisions: [{ rowId: 'row-1', decision: 'IGNORE' }] }, 'tenant-1', 'user-1');
    expect(result).toMatchObject({ ignored: 1, failed: 0 });
    expect(prisma.leadImportRow.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ decision: 'IGNORE', status: 'APPLIED' }) }));
    expect(prisma.lead).not.toHaveProperty('create');
    expect(prisma.leadImportRow.deleteMany).toHaveBeenCalledWith({ where: { batchId: batch.id } });

    expect(await service.confirmImport({ batchId: batch.id, decisions: [{ rowId: 'row-1', decision: 'IGNORE' }] }, 'tenant-1', 'user-1')).toEqual({ ignored: 1 });
    expect(prisma.leadImportBatch.updateMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    { decision: 'CREATE' as const, targetLeadId: undefined, output: 'created-1' },
    { decision: 'UPDATE' as const, targetLeadId: 'existing-1', output: 'existing-1' },
  ])('applies an explicit $decision decision to a tenant-owned lead', async ({ decision, targetLeadId, output }) => {
    const batch = {
      id: `batch-${decision}`, tenantId: 'tenant-1', status: 'PREVIEW_READY', expiresAt: new Date(Date.now() + 60_000),
      rows: [{ id: 'row-write', lineNumber: 2, status: 'READY', mappedValues: { name: 'Ana', email: 'ana@example.com' }, candidateLeadId: null, result: { candidates: [] }, error: null }],
    };
    prisma.leadImportBatch.findFirst = jest.fn().mockResolvedValue(batch);
    prisma.leadImportBatch.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.leadImportBatch.update = jest.fn().mockResolvedValue({});
    const tx = {
      lead: {
        create: jest.fn().mockResolvedValue({ id: output }),
        findFirst: jest.fn().mockResolvedValue({ id: targetLeadId }),
        update: jest.fn().mockResolvedValue({ id: output }),
      },
      customFieldValue: { upsert: jest.fn() },
      activityLog: { create: jest.fn() },
    };
    prisma.$transaction = jest.fn((callback: (client: any) => Promise<unknown>) => callback(tx));

    const result = await service.confirmImport({ batchId: batch.id, decisions: [{ rowId: 'row-write', decision, targetLeadId }] }, 'tenant-1', 'user-1');

    expect(result).toMatchObject({ [decision === 'CREATE' ? 'created' : 'updated']: 1, failed: 0 });
    if (decision === 'CREATE') expect(tx.lead.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tenantId: 'tenant-1', name: 'Ana' }) });
    else expect(tx.lead.findFirst).toHaveBeenCalledWith({ where: { id: 'existing-1', tenantId: 'tenant-1', mergedIntoId: null }, select: { id: true, ownerId: true } });
    expect(tx.activityLog.create).toHaveBeenCalled();
  });

  it('rejects the legacy destructive replace option before scheduling work', async () => {
    await expect(service.requestImport({ replaceExisting: true })).rejects.toThrow('replaceExisting=true não é mais aceito');
  });
});
