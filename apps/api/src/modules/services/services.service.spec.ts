import { Test, TestingModule } from '@nestjs/testing';
import { ServicesService } from './services.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('ServicesService', () => {
  let service: ServicesService;
  let prisma: any;

  const mockService = {
    id: 'srv-1',
    tenantId: 'tenant-1',
    name: 'Consultoria Financeira',
    description: 'Sessão 1:1',
    durationMin: 60,
    price: 15000, // in cents
    active: true,
    bufferMin: 15,
    availableFrom: null,
    availableUntil: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    availabilityWindows: [],
  };

  beforeEach(async () => {
    prisma = {
      service: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServicesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ServicesService>(ServicesService);
  });

  it('should list services for tenant', async () => {
    prisma.service.findMany.mockResolvedValue([mockService]);

    const result = await service.list({ tenantId: 'tenant-1' });
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Consultoria Financeira');
  });

  it('should get a service by id', async () => {
    prisma.service.findFirst.mockResolvedValue(mockService);

    const result = await service.get({ tenantId: 'tenant-1', input: { id: 'srv-1' } });
    expect(result.id).toBe('srv-1');
  });

  it('should throw if getting non-existent service', async () => {
    prisma.service.findFirst.mockResolvedValue(null);

    await expect(
      service.get({ tenantId: 'tenant-1', input: { id: 'srv-none' } }),
    ).rejects.toThrow();
  });

  it('should create a service', async () => {
    prisma.service.findFirst.mockResolvedValue(null); // No name duplicate
    prisma.service.create.mockResolvedValue(mockService);

    const result = await service.create({
      tenantId: 'tenant-1',
      locale: 'pt',
      input: {
        name: 'Consultoria Financeira',
        durationMin: 60,
        price: 15000,
      },
    });

    expect(result.id).toBe('srv-1');
    expect(prisma.service.create).toHaveBeenCalled();
  });

  it('should toggle service active state', async () => {
    prisma.service.findFirst.mockResolvedValue(mockService);
    prisma.service.update.mockResolvedValue({
      ...mockService,
      active: false,
    });

    const result = await service.toggleActive({
      tenantId: 'tenant-1',
      input: { id: 'srv-1' },
    });

    expect(result.active).toBe(false);
  });
});
