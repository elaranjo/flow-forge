import { Test, TestingModule } from '@nestjs/testing';
import { EmailTemplateService } from './email-template.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('EmailTemplateService', () => {
  let service: EmailTemplateService;
  let prisma: any;

  const mockTemplate = {
    id: 'tmpl-1',
    name: 'Welcome Email',
    subject: 'Welcome to FlowForge, {{name}}!',
    htmlBody: '<p>Hello {{name}}, welcome aboard!</p>',
    variables: ['name'],
    tenantId: 'tenant-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockPrisma = {
      emailTemplate: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailTemplateService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<EmailTemplateService>(EmailTemplateService);
    prisma = module.get(PrismaService);
  });

  describe('list', () => {
    it('should list all email templates for tenant', async () => {
      prisma.emailTemplate.findMany.mockResolvedValue([mockTemplate]);

      const res = await service.list('tenant-1');
      expect(res).toEqual([mockTemplate]);
      expect(prisma.emailTemplate.findMany).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-1' },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should throw if tenantId is missing', async () => {
      await expect(service.list(null)).rejects.toThrow('Tenant ID is required');
    });
  });

  describe('create', () => {
    it('should create template with variables', async () => {
      prisma.emailTemplate.create.mockResolvedValue(mockTemplate);

      const res = await service.create(
        {
          name: 'Welcome Email',
          subject: 'Welcome to FlowForge, {{name}}!',
          htmlBody: '<p>Hello {{name}}, welcome aboard!</p>',
          variables: ['name'],
        },
        'tenant-1',
      );

      expect(res).toEqual(mockTemplate);
      expect(prisma.emailTemplate.create).toHaveBeenCalledWith({
        data: {
          name: 'Welcome Email',
          subject: 'Welcome to FlowForge, {{name}}!',
          htmlBody: '<p>Hello {{name}}, welcome aboard!</p>',
          variables: ['name'],
          tenantId: 'tenant-1',
        },
      });
    });
  });

  describe('update', () => {
    it('should update existing template', async () => {
      prisma.emailTemplate.findFirst.mockResolvedValue(mockTemplate);
      prisma.emailTemplate.update.mockResolvedValue({
        ...mockTemplate,
        subject: 'Updated Subject',
      });

      const res = await service.update(
        {
          id: 'tmpl-1',
          name: 'Welcome Email',
          subject: 'Updated Subject',
          htmlBody: '<p>Updated</p>',
        },
        'tenant-1',
      );

      expect(res.subject).toBe('Updated Subject');
      expect(prisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: 'tmpl-1' },
        data: expect.objectContaining({ subject: 'Updated Subject' }),
      });
    });

    it('should throw error when template not found', async () => {
      prisma.emailTemplate.findFirst.mockResolvedValue(null);

      await expect(
        service.update(
          { id: 'nonexistent', name: 'Name', subject: 'Subj', htmlBody: 'Body' },
          'tenant-1',
        ),
      ).rejects.toThrow('Email template not found');
    });
  });

  describe('remove', () => {
    it('should delete existing template', async () => {
      prisma.emailTemplate.findFirst.mockResolvedValue(mockTemplate);
      prisma.emailTemplate.delete.mockResolvedValue(mockTemplate);

      const res = await service.remove({ id: 'tmpl-1' }, 'tenant-1');
      expect(res).toEqual({ success: true });
      expect(prisma.emailTemplate.delete).toHaveBeenCalledWith({ where: { id: 'tmpl-1' } });
    });
  });
});
