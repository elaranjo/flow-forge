import { Test, TestingModule } from '@nestjs/testing';
import { RbacService, GrantPermissionInput, CheckPermissionInput } from './rbac.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('RbacService', () => {
  let service: RbacService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RbacService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<RbacService>(RbacService);
    prisma = module.get(PrismaService);
  });

  describe('grantPermission', () => {
    it('should throw error if neither userId nor userGroupId is provided', async () => {
      await expect(
        service.grantPermission({
          tenantId: 'tenant-1',
          resourceType: 'WORKFLOW',
          resourceId: 'wf-1',
          permission: 'EXECUTE',
        } as any),
      ).rejects.toThrow('Either userId or userGroupId must be provided');
    });

    it('should insert permission into database', async () => {
      prisma.$executeRaw.mockResolvedValue(1);

      const input: GrantPermissionInput = {
        tenantId: 'tenant-1',
        resourceType: 'WORKFLOW',
        resourceId: 'wf-1',
        userId: 'user-1',
        permission: 'EXECUTE',
      };

      await service.grantPermission(input);
      expect(prisma.$executeRaw).toHaveBeenCalled();
    });
  });

  describe('hasPermission', () => {
    it('should check permission for user with no groups', async () => {
      // First call for groups returns empty array
      prisma.$queryRaw
        .mockResolvedValueOnce([]) // user groups
        .mockResolvedValueOnce([{ id: 'perm-1' }]); // permissions found

      const input: CheckPermissionInput = {
        tenantId: 'tenant-1',
        userId: 'user-1',
        resourceType: 'PIPELINE',
        resourceId: 'pipe-1',
        permission: 'VIEW',
      };

      const hasPerm = await service.hasPermission(input);
      expect(hasPerm).toBe(true);
    });

    it('should return false when permission is not found', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([]) // user groups
        .mockResolvedValueOnce([]); // no permissions

      const input: CheckPermissionInput = {
        tenantId: 'tenant-1',
        userId: 'user-2',
        resourceType: 'DASHBOARD',
        resourceId: 'dash-1',
        permission: 'MANAGE',
      };

      const hasPerm = await service.hasPermission(input);
      expect(hasPerm).toBe(false);
    });
  });
});
