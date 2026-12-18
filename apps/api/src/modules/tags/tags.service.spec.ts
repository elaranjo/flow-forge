import { Test, TestingModule } from '@nestjs/testing';
import { TagsService } from './tags.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('TagsService', () => {
  let service: TagsService;
  let prisma: jest.Mocked<PrismaService>;

  const mockTag = {
    id: 'tag-1',
    name: 'VIP Customer',
    color: '#38bdf8',
    tenantId: 'tenant-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    _count: { leads: 2, deals: 1, companies: 0 },
  };

  beforeEach(async () => {
    const mockPrisma = {
      tag: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TagsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<TagsService>(TagsService);
    prisma = module.get(PrismaService);
  });

  it('should list tags for tenant', async () => {
    (prisma.tag.findMany as jest.Mock).mockResolvedValue([mockTag]);

    const result = await service.list('tenant-1');
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('VIP Customer');
  });

  it('should create tag with tenant scoping', async () => {
    (prisma.tag.create as jest.Mock).mockResolvedValue(mockTag);

    const result = await service.create(
      { name: 'VIP Customer', color: '#38bdf8' },
      'tenant-1',
    );
    expect(result.id).toBe('tag-1');
    expect(prisma.tag.create).toHaveBeenCalledWith({
      data: {
        name: 'VIP Customer',
        color: '#38bdf8',
        tenantId: 'tenant-1',
      },
    });
  });

  it('should throw if tenantId is missing', async () => {
    await expect(service.list(null)).rejects.toThrow('Tenant ID is required');
  });
});
