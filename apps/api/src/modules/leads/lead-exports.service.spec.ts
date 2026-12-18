import { LeadExportsService } from './lead-exports.service';

describe('LeadExportsService', () => {
  it('streams a tenant-filtered CSV with formula neutralization and metadata-only audit', async () => {
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }) },
      customFieldDefinition: { findMany: jest.fn().mockResolvedValue([]) },
      lead: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([{ id: 'lead-1', name: '=HYPERLINK("https://bad")', email: 'ana@example.test' }]),
      },
      customFieldValue: { findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = new LeadExportsService(prisma as any);
    const chunks: string[] = [];
    for await (const chunk of service.streamCsv({
      tenantId: 'tenant-1',
      userId: 'user-1',
      input: { filters: { search: 'ana', status: 'NEW' }, fields: ['name', 'email'] },
    })) chunks.push(chunk);

    expect(chunks.join('')).toBe('\uFEFF"Nome","E-mail"\r\n"\'=HYPERLINK(""https://bad"")","ana@example.test"\r\n');
    expect(prisma.lead.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 'tenant-1', mergedIntoId: null, status: 'NEW', OR: expect.any(Array) }),
      select: { id: true, name: true, email: true },
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ tenantId: 'tenant-1', userId: 'user-1', action: 'LEAD_EXPORT', metadata: { filters: { search: 'ana', status: 'NEW' }, fields: ['name', 'email'], totalRows: 1 } }) }));
    expect(JSON.stringify(prisma.auditLog.create.mock.calls[0][0])).not.toContain('HYPERLINK');
  });

  it('rejects custom fields owned by another tenant before producing data', async () => {
    const prisma = {
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }) },
      customFieldDefinition: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new LeadExportsService(prisma as any);
    const iterator = service.streamCsv({ tenantId: 'tenant-1', userId: 'user-1', input: { filters: {}, fields: ['custom:foreign-field'] } });

    await expect(iterator.next()).rejects.toThrow('não pertencem ao tenant atual');
    expect(prisma.customFieldDefinition.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', entityType: 'LEAD', id: { in: ['foreign-field'] } } }));
  });
});
