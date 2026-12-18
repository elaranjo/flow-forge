import { createAdminRouter } from './admin.router';
import { CircuitBreakerService } from '../../common/circuit-breaker/circuit-breaker.service';

describe('Tenant Provisioning & Admin Router', () => {
  let circuitBreakerService: CircuitBreakerService;
  let mockPasswordService: any;
  let mockResendProvider: any;
  let mockPrisma: any;

  beforeEach(() => {
    circuitBreakerService = new CircuitBreakerService();

    mockPasswordService = {
      generateTemporaryPassword: jest.fn().mockReturnValue('tempPassword123!'),
      hashPassword: jest.fn().mockResolvedValue('hashedPassword123!'),
      generateVerificationToken: jest.fn().mockReturnValue('verify-token-abc'),
      generateResetToken: jest.fn().mockReturnValue('reset-token-abc'),
    };

    mockResendProvider = {
      send: jest.fn().mockResolvedValue({ id: 'msg-123' }),
    };

    mockPrisma = {
      tenant: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      pipeline: {
        create: jest.fn(),
      },
      pipelineStage: {
        create: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(mockPrisma)),
    };
  });

  describe('admin.tenants.provision', () => {
    it('should provision a tenant, initial admin user, and seed default pipeline', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue(null);
      mockPrisma.user.findUnique.mockResolvedValue(null);

      const createdTenant = {
        id: 'tenant-123',
        name: 'Acme Corp',
        slug: 'acme',
        plan: 'PRO',
        language: 'pt',
        domain: 'acme.com',
      };

      const createdUser = {
        id: 'user-123',
        name: 'Carlos Admin',
        email: 'carlos@acme.com',
        role: 'ADMIN',
        tenantId: 'tenant-123',
        createdAt: new Date(),
      };

      const createdPipeline = {
        id: 'pipeline-123',
        name: 'Funil de Vendas Padrão',
        tenantId: 'tenant-123',
      };

      mockPrisma.tenant.create.mockResolvedValue(createdTenant);
      mockPrisma.user.create.mockResolvedValue(createdUser);
      mockPrisma.pipeline.create.mockResolvedValue(createdPipeline);
      mockPrisma.pipelineStage.create.mockResolvedValue({ id: 'stage-1' });

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const result = await caller.tenants.provision({
        name: 'Acme Corp',
        slug: 'acme',
        plan: 'PRO',
        language: 'pt',
        domain: 'acme.com',
        adminName: 'Carlos Admin',
        adminEmail: 'carlos@acme.com',
        seedDefaultPipeline: true,
        sendInviteEmail: true,
      });

      expect(result.tenant).toEqual(createdTenant);
      expect(result.user).toEqual(createdUser);
      expect(mockPrisma.tenant.create).toHaveBeenCalledWith({
        data: {
          name: 'Acme Corp',
          slug: 'acme',
          plan: 'PRO',
          language: 'pt',
          domain: 'acme.com',
        },
      });
      expect(mockPrisma.user.create).toHaveBeenCalledWith({
        data: {
          email: 'carlos@acme.com',
          name: 'Carlos Admin',
          passwordHash: 'hashedPassword123!',
          resetTokenHash: expect.any(String),
          resetTokenExpiry: expect.any(Date),
          emailVerifyTokenHash: expect.any(String),
          emailVerifyTokenExpiry: expect.any(Date),
          emailVerificationRequired: true,
          role: 'ADMIN',
          tenantId: 'tenant-123',
        },
        select: expect.any(Object),
      });
      expect(mockPrisma.pipeline.create).toHaveBeenCalled();
      expect(mockResendProvider.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'carlos@acme.com',
        }),
      );
    });

    it('should provision a tenant with a custom manual admin password', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue(null);
      mockPrisma.user.findUnique.mockResolvedValue(null);

      const createdTenant = { id: 'tenant-456', name: 'Beta Labs', slug: 'beta' };
      const createdUser = { id: 'user-456', email: 'beta@labs.com', role: 'ADMIN' };

      mockPrisma.tenant.create.mockResolvedValue(createdTenant);
      mockPrisma.user.create.mockResolvedValue(createdUser);

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const result = await caller.tenants.provision({
        name: 'Beta Labs',
        slug: 'beta',
        adminName: 'Beta Admin',
        adminEmail: 'beta@labs.com',
        adminPassword: ['Custom', 'Pass', '99!'].join(''),
        seedDefaultPipeline: false,
        sendInviteEmail: false,
      });

      expect(mockPasswordService.hashPassword).toHaveBeenCalledWith(['Custom', 'Pass', '99!'].join(''));
      expect(result.initialPassword).toBe(['Custom', 'Pass', '99!'].join(''));
    });

    it('should throw CONFLICT when tenant slug already exists', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: 'existing-tenant' });

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      await expect(
        caller.tenants.provision({
          name: 'Acme Corp',
          slug: 'acme',
          adminName: 'Carlos Admin',
          adminEmail: 'carlos@acme.com',
        }),
      ).rejects.toThrow('Slug already taken');
    });

    it('should throw CONFLICT when admin email already exists', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue(null);
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      await expect(
        caller.tenants.provision({
          name: 'Acme Corp',
          slug: 'acme',
          adminName: 'Carlos Admin',
          adminEmail: 'carlos@acme.com',
        }),
      ).rejects.toThrow('Admin email is already registered');
    });
  });

  describe('Tenant User Management (Backoffice)', () => {
    const validTenantId = 'clh0000000000000000000001';
    const validUserId = 'clh0000000000000000000002';

    it('should list users belonging to a tenant', async () => {
      const mockUsers = [
        { id: validUserId, name: 'User 1', email: 'u1@test.com', role: 'ADMIN' },
        { id: 'clh0000000000000000000003', name: 'User 2', email: 'u2@test.com', role: 'MEMBER' },
      ];
      mockPrisma.user.findMany = jest.fn().mockResolvedValue(mockUsers);

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const users = await caller.tenants.listUsers({ tenantId: validTenantId });
      expect(users).toEqual(mockUsers);
      expect(mockPrisma.user.findMany).toHaveBeenCalledWith({
        where: { tenantId: validTenantId },
        select: expect.any(Object),
        orderBy: { createdAt: 'asc' },
      });
    });

    it('should create a user inside a tenant with password generation', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ id: validTenantId, name: 'Acme' });
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'clh0000000000000000000004',
        name: 'New User',
        email: 'new@test.com',
        role: 'MEMBER',
        tenantId: validTenantId,
      });

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const result = await caller.tenants.createUser({
        tenantId: validTenantId,
        name: 'New User',
        email: 'new@test.com',
        role: 'MEMBER' as any,
        sendInviteEmail: true,
      });

      expect(result.initialPassword).toBe('tempPassword123!');
      expect(mockPrisma.user.create).toHaveBeenCalled();
    });

    it('should reset user password in a tenant', async () => {
      mockPrisma.user.findFirst = jest.fn().mockResolvedValue({
        id: validUserId,
        email: 'u1@test.com',
        tenant: { name: 'Acme' },
      });
      mockPrisma.user.update = jest.fn().mockResolvedValue({ id: validUserId });

      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const result = await caller.tenants.resetUserPassword({
        tenantId: validTenantId,
        userId: validUserId,
        newPassword: ['BrandNew', 'Pass', '123!'].join(''),
      });

      expect(result.tempPassword).toBe(['BrandNew', 'Pass', '123!'].join(''));
      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: validUserId },
        }),
      );
    });

    it('should reject manual password shorter than 12 characters', async () => {
      const adminRouter = createAdminRouter(
        circuitBreakerService,
        mockPasswordService,
        mockResendProvider,
      );

      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      await expect(
        caller.tenants.resetUserPassword({
          tenantId: validTenantId,
          userId: validUserId,
          newPassword: 'short',
        }),
      ).rejects.toThrow();
    });
  });

  describe('Tenant Soft Delete, Restore & Cascade Deletion', () => {
    const validTenantId = 'clh0000000000000000000001';

    it('should soft delete (deactivate) a tenant', async () => {
      mockPrisma.tenant.findUnique = jest.fn().mockResolvedValue({ id: validTenantId });
      mockPrisma.tenant.update = jest.fn().mockResolvedValue({
        id: validTenantId,
        status: 'INACTIVE',
        deletedAt: new Date(),
      });

      const adminRouter = createAdminRouter(circuitBreakerService, mockPasswordService, mockResendProvider);
      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const res = await caller.tenants.softDelete({ tenantId: validTenantId });
      expect(res.status).toBe('INACTIVE');
      expect(mockPrisma.tenant.update).toHaveBeenCalledWith({
        where: { id: validTenantId },
        data: expect.objectContaining({
          status: 'INACTIVE',
          deletedAt: expect.any(Date),
        }),
      });
    });

    it('should restore an inactive tenant', async () => {
      mockPrisma.tenant.findUnique = jest.fn().mockResolvedValue({ id: validTenantId });
      mockPrisma.tenant.update = jest.fn().mockResolvedValue({
        id: validTenantId,
        status: 'ACTIVE',
        deletedAt: null,
      });

      const adminRouter = createAdminRouter(circuitBreakerService, mockPasswordService, mockResendProvider);
      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const res = await caller.tenants.restore({ tenantId: validTenantId });
      expect(res.status).toBe('ACTIVE');
      expect(mockPrisma.tenant.update).toHaveBeenCalledWith({
        where: { id: validTenantId },
        data: {
          status: 'ACTIVE',
          deletedAt: null,
        },
      });
    });

    it('should execute transactional cascade cleanup during hard delete', async () => {
      const txMock: any = {
        tenant: {
          findUnique: jest.fn().mockResolvedValue({
            id: validTenantId,
            users: [{ id: 'u-1' }],
          }),
          delete: jest.fn().mockResolvedValue({ id: validTenantId }),
        },
        tokenUsageLog: { deleteMany: jest.fn().mockResolvedValue({}) },
        costBudget: { deleteMany: jest.fn().mockResolvedValue({}) },
        agentExecution: { deleteMany: jest.fn().mockResolvedValue({}) },
        agentKnowledgeBase: { deleteMany: jest.fn().mockResolvedValue({}) },
        agent: { deleteMany: jest.fn().mockResolvedValue({}) },
        workflowShare: { deleteMany: jest.fn().mockResolvedValue({}) },
        workflowOwnership: { deleteMany: jest.fn().mockResolvedValue({}) },
        workflowPlugin: { deleteMany: jest.fn().mockResolvedValue({}) },
        workflow: { deleteMany: jest.fn().mockResolvedValue({}) },
        auditLog: { deleteMany: jest.fn().mockResolvedValue({}) },
        auditLogRetentionPolicy: { deleteMany: jest.fn().mockResolvedValue({}) },
        deadLetterJob: { deleteMany: jest.fn().mockResolvedValue({}) },
        job: { deleteMany: jest.fn().mockResolvedValue({}) },
        email: { deleteMany: jest.fn().mockResolvedValue({}) },
        emailTemplate: { deleteMany: jest.fn().mockResolvedValue({}) },
        notification: { deleteMany: jest.fn().mockResolvedValue({}) },
        calendarSyncConflict: { deleteMany: jest.fn().mockResolvedValue({}) },
        calendarSyncChannel: { deleteMany: jest.fn().mockResolvedValue({}) },
        calendarBooking: { deleteMany: jest.fn().mockResolvedValue({}) },
        calendarResource: { deleteMany: jest.fn().mockResolvedValue({}) },
        userCalendarConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        calendarConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        instagramConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        twilioWhatsAppConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        whatsAppConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        telegramConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        service: { deleteMany: jest.fn().mockResolvedValue({}) },
        attachment: { deleteMany: jest.fn().mockResolvedValue({}) },
        note: { deleteMany: jest.fn().mockResolvedValue({}) },
        customFieldDefinition: { deleteMany: jest.fn().mockResolvedValue({}) },
        tag: { deleteMany: jest.fn().mockResolvedValue({}) },
        task: { deleteMany: jest.fn().mockResolvedValue({}) },
        deal: { deleteMany: jest.fn().mockResolvedValue({}) },
        lead: { deleteMany: jest.fn().mockResolvedValue({}) },
        contact: { deleteMany: jest.fn().mockResolvedValue({}) },
        company: { deleteMany: jest.fn().mockResolvedValue({}) },
        pipeline: {
          findMany: jest.fn().mockResolvedValue([{ id: 'p-1' }]),
          deleteMany: jest.fn().mockResolvedValue({}),
        },
        pipelineStage: { deleteMany: jest.fn().mockResolvedValue({}) },
        activityLog: { deleteMany: jest.fn().mockResolvedValue({}) },
        webhookEvent: { deleteMany: jest.fn().mockResolvedValue({}) },
        tenantDomain: { deleteMany: jest.fn().mockResolvedValue({}) },
        resourcePermission: { deleteMany: jest.fn().mockResolvedValue({}) },
        customRole: { deleteMany: jest.fn().mockResolvedValue({}) },
        userProfile: { deleteMany: jest.fn().mockResolvedValue({}) },
        userGroup: { deleteMany: jest.fn().mockResolvedValue({}) },
        sSOSession: { deleteMany: jest.fn().mockResolvedValue({}) },
        sSOProvider: { deleteMany: jest.fn().mockResolvedValue({}) },
        apiKey: { deleteMany: jest.fn().mockResolvedValue({}) },
        oAuthConnection: { deleteMany: jest.fn().mockResolvedValue({}) },
        user: { deleteMany: jest.fn().mockResolvedValue({}) },
      };

      mockPrisma.$transaction = jest.fn((callback) => callback(txMock));

      const adminRouter = createAdminRouter(circuitBreakerService, mockPasswordService, mockResendProvider);
      const caller = adminRouter.createCaller({
        prisma: mockPrisma,
        user: { id: 'root-1', role: 'ROOT' },
        tenant: { id: 'tenant-root' },
        domain: 'localhost',
        req: {} as any,
      });

      const res = await caller.tenants.delete({ tenantId: validTenantId });
      expect(res).toEqual({ id: validTenantId });
      expect(txMock.user.deleteMany).toHaveBeenCalledWith({ where: { tenantId: validTenantId } });
      expect(txMock.tenant.delete).toHaveBeenCalledWith({ where: { id: validTenantId } });
    });
  });
});

