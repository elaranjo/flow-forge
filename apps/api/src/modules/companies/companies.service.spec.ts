import { Test, TestingModule } from '@nestjs/testing';
import { CompaniesService } from './companies.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('CompaniesService', () => {
  let service: CompaniesService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const mockPrisma = {
      company: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CompaniesService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<CompaniesService>(CompaniesService);
    prisma = module.get(PrismaService);
  });

  it('should find all companies for tenant', async () => {
    const mockCompanies = [{ id: 'comp1', name: 'Acme Corp', tenantId: 't1' }];
    (prisma.company.findMany as jest.Mock).mockResolvedValue(mockCompanies);

    const result = await service.findAll('t1');
    expect(result).toEqual(mockCompanies);
    expect(prisma.company.findMany).toHaveBeenCalledWith({
      where: { tenantId: 't1' },
      include: { contacts: true, leads: true, deals: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('should create a company with tenant scoping', async () => {
    const companyData = { name: 'Tech Solutions Ltd', industry: 'Software' };
    const createdCompany = { id: 'comp2', ...companyData, tenantId: 't1' };
    (prisma.company.create as jest.Mock).mockResolvedValue(createdCompany);

    const result = await service.create(companyData as any, 't1');
    expect(result).toEqual(createdCompany);
    expect(prisma.company.create).toHaveBeenCalledWith({
      data: { ...companyData, tenantId: 't1' },
    });
  });

  it('should update a company', async () => {
    const updateData = { name: 'Tech Solutions Global' };
    (prisma.company.update as jest.Mock).mockResolvedValue({ id: 'comp2', ...updateData });

    const result = await service.update('comp2', updateData as any, 't1');
    expect(result.name).toBe('Tech Solutions Global');
    expect(prisma.company.update).toHaveBeenCalledWith({
      where: { id: 'comp2' },
      data: updateData,
    });
  });

  it('should delete a company', async () => {
    (prisma.company.delete as jest.Mock).mockResolvedValue({ id: 'comp2' });

    const result = await service.delete('comp2', 't1');
    expect(result.id).toBe('comp2');
    expect(prisma.company.delete).toHaveBeenCalledWith({ where: { id: 'comp2' } });
  });
});
