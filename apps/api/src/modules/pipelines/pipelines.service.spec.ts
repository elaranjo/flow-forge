import { Test, TestingModule } from '@nestjs/testing';
import { PipelinesService } from './pipelines.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('PipelinesService', () => {
  let service: PipelinesService;
  let prisma: jest.Mocked<PrismaService>;

  const mockPipeline = {
    id: 'pipe-1',
    name: 'Sales Pipeline',
    tenantId: 'tenant-1',
    isDefault: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockStage = {
    id: 'stage-1',
    name: 'Discovery',
    order: 0,
    pipelineId: 'pipe-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockPrisma = {
      pipeline: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      pipelineStage: {
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PipelinesService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<PipelinesService>(PipelinesService);
    prisma = module.get(PrismaService);
  });

  it('should list pipelines for tenant', async () => {
    (prisma.pipeline.findMany as jest.Mock).mockResolvedValue([mockPipeline]);

    const result = await service.listPipelines('tenant-1');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('pipe-1');
    expect(prisma.pipeline.findMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1' },
      orderBy: { createdAt: 'asc' },
    });
  });

  it('should list stages for a pipeline', async () => {
    (prisma.pipelineStage.findMany as jest.Mock).mockResolvedValue([mockStage]);

    const result = await service.listStages('pipe-1');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('stage-1');
    expect(prisma.pipelineStage.findMany).toHaveBeenCalledWith({
      where: { pipelineId: 'pipe-1' },
      orderBy: { order: 'asc' },
    });
  });

  it('should create a pipeline', async () => {
    (prisma.pipeline.create as jest.Mock).mockResolvedValue(mockPipeline);

    const result = await service.createPipeline({ name: 'Sales Pipeline' }, 'tenant-1');
    expect(result.id).toBe('pipe-1');
    expect(prisma.pipeline.create).toHaveBeenCalledWith({
      data: {
        name: 'Sales Pipeline',
        tenantId: 'tenant-1',
        isDefault: false,
      },
    });
  });
});
