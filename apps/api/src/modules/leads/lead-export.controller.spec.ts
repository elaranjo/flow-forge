import { ForbiddenException } from '@nestjs/common';
import { LeadExportController } from './lead-export.controller';

describe('LeadExportController permissions and audit', () => {
  it('streams for an authorized manager', async () => {
    const leadExportsService = {
      streamCsv: jest.fn(async function* () { yield '\uFEFF"Nome"\r\n'; }),
      auditDeniedAttempt: jest.fn(),
    };
    const controller = new LeadExportController(leadExportsService as any);
    const response = { status: jest.fn(), setHeader: jest.fn(), write: jest.fn().mockReturnValue(true), end: jest.fn() };
    await controller.exportCsv({ filters: {}, fields: ['name'] }, { user: { id: 'manager-1', tenantId: 'tenant-1', role: 'MANAGER' } } as any, response as any);
    expect(leadExportsService.streamCsv).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', userId: 'manager-1' }));
    expect(response.write).toHaveBeenCalledWith('\uFEFF"Nome"\r\n');
    expect(response.end).toHaveBeenCalled();
    expect(leadExportsService.auditDeniedAttempt).not.toHaveBeenCalled();
  });

  it('denies a viewer and audits only the request metadata', async () => {
    const leadExportsService = { streamCsv: jest.fn(), auditDeniedAttempt: jest.fn().mockResolvedValue(undefined) };
    const controller = new LeadExportController(leadExportsService as any);
    const body = { filters: { search: 'Marta' }, fields: ['name'] };
    const request = { user: { id: 'viewer-1', tenantId: 'tenant-1', role: 'VIEWER' }, ip: '127.0.0.1', get: () => 'playwright' };
    await expect(controller.exportCsv(body, request as any, {} as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(leadExportsService.auditDeniedAttempt).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', userId: 'viewer-1', input: body, userAgent: 'playwright' }));
    expect(leadExportsService.streamCsv).not.toHaveBeenCalled();
  });
});
