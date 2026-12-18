import { Test, TestingModule } from '@nestjs/testing';
import { ContactsService } from './contacts.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('ContactsService', () => {
  let service: ContactsService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const mockPrisma = {
      contact: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContactsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ContactsService>(ContactsService);
    prisma = module.get(PrismaService);
  });

  it('should find all contacts for tenant', async () => {
    const mockContacts = [{ id: 'c1', name: 'John Doe', tenantId: 't1' }];
    (prisma.contact.findMany as jest.Mock).mockResolvedValue(mockContacts);

    const result = await service.findAll('t1');
    expect(result).toEqual(mockContacts);
    expect(prisma.contact.findMany).toHaveBeenCalledWith({
      where: { tenantId: 't1' },
      include: { company: true, leads: true, deals: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('should create a contact with tenant scoping', async () => {
    const contactData = { name: 'Jane Smith', email: 'jane@example.com' };
    const createdContact = { id: 'c2', ...contactData, tenantId: 't1' };
    (prisma.contact.create as jest.Mock).mockResolvedValue(createdContact);

    const result = await service.create(contactData as any, 't1');
    expect(result).toEqual(createdContact);
    expect(prisma.contact.create).toHaveBeenCalledWith({
      data: { ...contactData, tenantId: 't1' },
    });
  });

  it('should update a contact', async () => {
    const updateData = { name: 'Jane Updated' };
    (prisma.contact.update as jest.Mock).mockResolvedValue({ id: 'c2', name: 'Jane Updated' });

    const result = await service.update('c2', updateData as any, 't1');
    expect(result.name).toBe('Jane Updated');
    expect(prisma.contact.update).toHaveBeenCalledWith({
      where: { id: 'c2', tenantId: 't1' },
      data: updateData,
    });
  });

  it('should delete a contact', async () => {
    (prisma.contact.delete as jest.Mock).mockResolvedValue({ id: 'c2' });

    const result = await service.delete('c2', 't1');
    expect(result.id).toBe('c2');
    expect(prisma.contact.delete).toHaveBeenCalledWith({ where: { id: 'c2', tenantId: 't1' } });
  });
});
