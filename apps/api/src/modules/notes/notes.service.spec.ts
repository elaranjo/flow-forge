import { Test, TestingModule } from '@nestjs/testing';
import { NotesService } from './notes.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('NotesService', () => {
  let service: NotesService;
  let prisma: jest.Mocked<PrismaService>;

  const mockNote = {
    id: 'note-1',
    content: 'Client requested follow up next Tuesday',
    authorId: 'user-1',
    leadId: 'lead-1',
    tenantId: 'tenant-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    author: { id: 'user-1', name: 'John Doe', email: 'john@example.com' },
  };

  beforeEach(async () => {
    const mockPrisma = {
      note: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotesService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<NotesService>(NotesService);
    prisma = module.get(PrismaService);
  });

  it('should list notes for tenant', async () => {
    (prisma.note.findMany as jest.Mock).mockResolvedValue([mockNote]);

    const result = await service.list('tenant-1');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('note-1');
  });

  it('should create note with author, entity relation and tenant', async () => {
    (prisma.note.create as jest.Mock).mockResolvedValue(mockNote);

    const result = await service.create(
      { content: 'Client requested follow up', entityId: 'lead-1', entityType: 'LEAD' },
      'tenant-1',
      'user-1',
    );
    expect(result.id).toBe('note-1');
    expect(prisma.note.create).toHaveBeenCalledWith({
      data: {
        content: 'Client requested follow up',
        leadId: 'lead-1',
        tenantId: 'tenant-1',
        authorId: 'user-1',
      },
      include: expect.any(Object),
    });
  });

  it('should throw if tenantId is missing', async () => {
    await expect(service.list(null)).rejects.toThrow('Tenant ID is required');
  });
});
