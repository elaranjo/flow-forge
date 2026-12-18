import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { ResendProvider } from '../email/resend.provider';
import { BadRequestException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: any;
  let passwordService: any;
  let resendProvider: any;

  const mockUser = {
    id: 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    role: 'ADMIN' as const,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockPrisma = {
      user: {
        findMany: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        findFirstOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      customRole: {
        findMany: jest.fn(),
        findUniqueOrThrow: jest.fn(),
      },
    };

    const mockPasswordService = {
      validatePasswordStrength: jest.fn().mockResolvedValue({ isStrong: true }),
      hashPassword: jest.fn().mockResolvedValue('hashed_pwd_123'),
    };

    const mockResendProvider = {
      sendEmail: jest.fn().mockResolvedValue({ id: 'email-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: PasswordService, useValue: mockPasswordService },
        { provide: ResendProvider, useValue: mockResendProvider },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get(PrismaService);
    passwordService = module.get(PasswordService);
    resendProvider = module.get(ResendProvider);
  });

  describe('list', () => {
    it('should return parsed list of users', async () => {
      prisma.user.findMany.mockResolvedValue([mockUser]);

      const result = await service.list('tenant-1');
      expect(result).toHaveLength(1);
      expect(result[0].email).toBe('test@example.com');
      expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1' } });
    });
  });

  describe('get', () => {
    it('should return user by id', async () => {
      prisma.user.findFirstOrThrow.mockResolvedValue(mockUser);

      const result = await service.get({ id: 'user-1' }, 'tenant-1');
      expect(result.id).toBe('user-1');
      expect(prisma.user.findFirstOrThrow).toHaveBeenCalledWith({ where: { id: 'user-1', tenantId: 'tenant-1' } });
    });
  });

  describe('create', () => {
    it('should validate and create new user', async () => {
      prisma.user.create.mockResolvedValue(mockUser);

      const result = await service.create({
        email: 'test@example.com',
        name: 'Test User',
        role: 'ADMIN',
      });

      expect(result.email).toBe('test@example.com');
      expect(prisma.user.create).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should reject weak password during user update', async () => {
      passwordService.validatePasswordStrength.mockResolvedValue({
        isStrong: false,
        feedback: 'Too short',
      });

      await expect(
        service.update({
          id: 'user-1',
          data: { password: '123' },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should hash strong password and update user', async () => {
      passwordService.validatePasswordStrength.mockResolvedValue({ isStrong: true });
      passwordService.hashPassword.mockResolvedValue('secure_hashed_password');
      prisma.user.update.mockResolvedValue(mockUser);

      const result = await service.update({
        id: 'user-1',
        data: { password: ['Str0ng!', 'Pass', '#2026'].join('') },
      });

      expect(result.id).toBe('user-1');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: expect.objectContaining({ passwordHash: 'secure_hashed_password' }),
      });
    });
  });

  describe('remove', () => {
    it('should delete user by id', async () => {
      prisma.user.delete.mockResolvedValue(mockUser);

      const result = await service.remove({ id: 'user-1' });
      expect(result.id).toBe('user-1');
      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'user-1' } });
    });
  });
});
