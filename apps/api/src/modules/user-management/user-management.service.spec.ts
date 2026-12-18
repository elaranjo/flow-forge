import { Test, TestingModule } from '@nestjs/testing';
import { UserManagementService } from './user-management.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('UserManagementService', () => {
  let service: UserManagementService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      userProfile: {
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      userGroup: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      userGroupMember: {
        create: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserManagementService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UserManagementService>(UserManagementService);
    prisma = module.get(PrismaService);
  });

  describe('User Profiles', () => {
    it('should list and create profiles for tenant', async () => {
      const mockProfile = { id: 'prof-1', name: 'Sales Rep', tenantId: 'tenant-1' };
      prisma.userProfile.create.mockResolvedValue(mockProfile);
      prisma.userProfile.findMany.mockResolvedValue([mockProfile]);

      const created = await service.createProfile({ name: 'Sales Rep' }, 'tenant-1');
      expect(created.name).toBe('Sales Rep');
      expect(prisma.userProfile.create).toHaveBeenCalledWith({
        data: { name: 'Sales Rep', tenantId: 'tenant-1' },
      });

      const list = await service.listProfiles('tenant-1');
      expect(list).toHaveLength(1);
    });
  });

  describe('User Groups', () => {
    it('should create user group with role associations', async () => {
      const mockGroup = { id: 'grp-1', name: 'Field Agents', tenantId: 'tenant-1' };
      prisma.userGroup.create.mockResolvedValue(mockGroup);

      const created = await service.createGroup(
        { name: 'Field Agents', roleIds: ['role-1', 'role-2'] },
        'tenant-1',
      );

      expect(created.name).toBe('Field Agents');
      expect(prisma.userGroup.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'Field Agents',
            tenantId: 'tenant-1',
          }),
        }),
      );
    });

    it('should delete user group', async () => {
      prisma.userGroup.delete.mockResolvedValue({ id: 'grp-1' });

      await service.deleteGroup('grp-1');
      expect(prisma.userGroup.delete).toHaveBeenCalledWith({ where: { id: 'grp-1' } });
    });
  });
});
