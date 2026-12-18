import { Test, TestingModule } from '@nestjs/testing';
import { TasksService } from './tasks.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('TasksService', () => {
  let service: TasksService;
  let prisma: jest.Mocked<PrismaService>;

  const mockDbTask = {
    id: 't-1',
    title: 'Follow up call',
    description: 'Call lead about demo',
    status: 'TODO' as const,
    assigneeId: 'user-1',
    leadId: null,
    dealId: null,
    pipelineStageId: null,
    dueDate: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    tenantId: 'tenant-1',
  };

  beforeEach(async () => {
    const mockPrisma = {
      task: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findFirstOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      deal: { findFirst: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
    prisma = module.get(PrismaService);
  });

  it('should list tasks for tenant', async () => {
    (prisma.task.findMany as jest.Mock).mockResolvedValue([mockDbTask]);

    const result = await service.list('tenant-1');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('t-1');
    expect(prisma.task.findMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1' },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('should get a single task by id', async () => {
    (prisma.task.findFirstOrThrow as jest.Mock).mockResolvedValue(mockDbTask);

    const result = await service.get({ id: 't-1' }, 'tenant-1');
    expect(result.id).toBe('t-1');
    expect(result.title).toBe('Follow up call');
  });

  it('should create a task with validation', async () => {
    (prisma.task.create as jest.Mock).mockResolvedValue(mockDbTask);

    const input = {
      title: 'Follow up call',
      description: 'Call lead about demo',
      status: 'TODO' as const,
      assigneeId: 'user-1',
    };

    const result = await service.create(input, 'tenant-1');
    expect(result.id).toBe('t-1');
    expect(prisma.task.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: 'Follow up call',
        tenantId: 'tenant-1',
      }),
    });
  });

  it('returns the task already created for a sales proposal instead of creating a duplicate', async () => {
    (prisma.task.findFirst as jest.Mock).mockResolvedValue(mockDbTask);

    const result = await service.createForSalesProposal({
      tenantId: 'tenant-1', userId: 'user-1', proposalId: 'proposal-1', companyId: 'company-1', dealId: 'deal-1',
      title: 'Call buyer', description: null, dueAt: null,
    });

    expect(result.id).toBe('t-1');
    expect(prisma.task.findFirst).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1', salesActionProposalId: 'proposal-1' } });
    expect(prisma.task.create).not.toHaveBeenCalled();
  });

  it('creates a confirmed sales task with a unique proposal association and linked deal', async () => {
    (prisma.task.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.deal.findFirst as jest.Mock).mockResolvedValue({ id: 'deal-1' });
    (prisma.task.create as jest.Mock).mockResolvedValue(mockDbTask);

    await service.createForSalesProposal({
      tenantId: 'tenant-1', userId: 'user-1', proposalId: 'proposal-1', companyId: 'company-1', dealId: 'deal-1',
      title: 'Call buyer', description: 'Discuss next steps', dueAt: null,
    });

    expect(prisma.deal.findFirst).toHaveBeenCalledWith({
      where: { id: 'deal-1', tenantId: 'tenant-1', companyId: 'company-1' },
      select: { id: true },
    });
    expect(prisma.task.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      tenantId: 'tenant-1', dealId: 'deal-1', assigneeId: 'user-1', salesActionProposalId: 'proposal-1',
    }) });
  });
});
