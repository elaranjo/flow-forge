import { ValidationPipe } from '@nestjs/common';
import { PrivacyRequestScope } from '@prisma/client';
import { CreatePrivacyExportRequestDto } from './create-privacy-export-request.dto';
import { PrivacyExportController } from './privacy-export.controller';

describe('PrivacyExportController', () => {
  it('derives the request tenant and actor from the authenticated session', async () => {
    const service = {
      createRequest: jest.fn().mockResolvedValue({ protocol: 'FF-PRIV-ABC123', scope: 'SELF', status: 'RECEIVED' }),
    };
    const controller = new PrivacyExportController(service as any);

    await controller.create({ scope: PrivacyRequestScope.SELF }, {
      user: { id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' },
    } as any);

    expect(service.createRequest).toHaveBeenCalledWith(
      { id: 'user-1', tenantId: 'tenant-1', role: 'MEMBER' },
      PrivacyRequestScope.SELF,
    );
  });

  it('rejects caller-supplied tenant or subject identifiers', async () => {
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

    await expect(pipe.transform(
      { scope: PrivacyRequestScope.SELF, tenantId: 'tenant-other', subjectUserId: 'user-other' },
      { type: 'body', metatype: CreatePrivacyExportRequestDto },
    )).rejects.toBeDefined();
  });
});
