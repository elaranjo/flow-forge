import { Test, TestingModule } from '@nestjs/testing';
import { CustomFieldsService } from './custom-fields.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('CustomFieldsService', () => {
  let service: CustomFieldsService;
  let prisma: any;

  const mockDefinition = {
    id: 'cfd-1',
    name: 'industry',
    label: 'Industry Sector',
    type: 'SELECT',
    entityType: 'LEAD',
    options: ['Tech', 'Health', 'Finance'],
    required: false,
    order: 1,
    tenantId: 'tenant-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockPrisma = {
      customFieldDefinition: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      customFieldValue: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomFieldsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<CustomFieldsService>(CustomFieldsService);
    prisma = module.get(PrismaService);
  });

  describe('listDefinitions', () => {
    it('should list definitions for tenant', async () => {
      prisma.customFieldDefinition.findMany.mockResolvedValue([mockDefinition]);

      const res = await service.listDefinitions('tenant-1');
      expect(res).toHaveLength(1);
      expect(res[0].name).toBe('industry');
      expect(prisma.customFieldDefinition.findMany).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-1' },
        orderBy: [{ entityType: 'asc' }, { order: 'asc' }],
      });
    });

    it('should throw if tenantId is missing', async () => {
      await expect(service.listDefinitions(null)).rejects.toThrow('Tenant ID is required');
    });
  });

  describe('createDefinition', () => {
    it('should create definition with options and order', async () => {
      prisma.customFieldDefinition.create.mockResolvedValue(mockDefinition);

      const res = await service.createDefinition(
        {
          name: 'industry',
          label: 'Industry Sector',
          type: 'SELECT' as any,
          entityType: 'LEAD' as any,
          options: ['Tech', 'Health'],
          required: false,
          order: 1,
        },
        'tenant-1',
      );

      expect(res.name).toBe('industry');
      expect(prisma.customFieldDefinition.create).toHaveBeenCalled();
    });
  });

  describe('setFieldValue', () => {
    it('should throw error if field definition not found for tenant', async () => {
      prisma.customFieldDefinition.findFirst.mockResolvedValue(null);

      await expect(
        service.setFieldValue(
          {
            customFieldDefinitionId: 'cfd-unknown',
            entityType: 'LEAD' as any,
            entityId: 'lead-1',
            value: 'Tech',
          },
          'tenant-1',
        ),
      ).rejects.toThrow('Custom field definition not found');
    });

    it('should create field value if none exists yet', async () => {
      prisma.customFieldDefinition.findFirst.mockResolvedValue(mockDefinition);
      prisma.customFieldValue.upsert.mockResolvedValue({
        id: 'cfv-1',
        value: 'Tech',
        leadId: 'lead-1',
        customFieldDefinitionId: 'cfd-1',
      });

      const res = await service.setFieldValue(
        {
          customFieldDefinitionId: 'cfd-1',
          entityType: 'LEAD' as any,
          entityId: 'lead-1',
          value: 'Tech',
        },
        'tenant-1',
      );

      expect(res.value).toBe('Tech');
      expect(prisma.customFieldValue.upsert).toHaveBeenCalled();
    });
  });

  describe('getFieldValues', () => {
    it('limits field values to definitions owned by the active tenant', async () => {
      prisma.customFieldValue.findMany.mockResolvedValue([]);
      await service.getFieldValues({ entityType: 'LEAD' as any, entityId: 'lead-foreign' }, 'tenant-1');
      expect(prisma.customFieldValue.findMany).toHaveBeenCalledWith({
        where: { customFieldDefinition: { tenantId: 'tenant-1', entityType: 'LEAD' }, leadId: 'lead-foreign' },
        include: { customFieldDefinition: true },
      });
    });
  });
});
