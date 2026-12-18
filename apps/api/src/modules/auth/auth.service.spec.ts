import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ResendProvider } from '../email/resend.provider';
import * as businessMetrics from '../../metrics/business-metrics';

describe('AuthService', () => {
  const prisma = {
    $transaction: jest.fn(),
    tenant: { create: jest.fn() },
    authActionRateLimit: { upsert: jest.fn() },
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    loginAttempt: {
      count: jest.fn(),
      create: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const passwordService = {
    verifyPassword: jest.fn(),
    validatePasswordStrength: jest.fn(),
    hashPassword: jest.fn(),
    generateVerificationToken: jest.fn(),
  };

  const jwtService = {
    sign: jest.fn(),
  };

  const resendProvider = {
    send: jest.fn(),
    renderTemplate: jest.fn(),
  };

  let authService: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    authService = new AuthService(
      prisma as unknown as PrismaService,
      passwordService as unknown as PasswordService,
      jwtService as unknown as JwtService,
      resendProvider as unknown as ResendProvider,
    );

    prisma.loginAttempt.count.mockResolvedValue(0);
    prisma.loginAttempt.create.mockResolvedValue({ id: 'attempt-1' });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    prisma.authActionRateLimit.upsert.mockResolvedValue({ attempts: 1 });
  });

  describe('register', () => {
    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.tenant.create.mockResolvedValue({ id: 'tenant-1' });
      prisma.user.create.mockResolvedValue({ id: 'user-1', email: 'new@example.com', tenantId: 'tenant-1' });
      prisma.$transaction.mockImplementation((callback) => callback({ tenant: prisma.tenant, user: prisma.user }));
      passwordService.validatePasswordStrength.mockResolvedValue({ isStrong: true, feedback: [] });
      passwordService.hashPassword.mockResolvedValue('hashed-password');
      passwordService.generateVerificationToken.mockReturnValue('verification-token');
      resendProvider.send.mockResolvedValue({ success: true, messageId: 'email-1' });
    });

    it('creates the tenant and first user in one transaction with a hashed verification token', async () => {
      await authService.register({ email: ' NEW@example.com ', name: 'New User', password: ['Valid', 'Pass', '123!'].join('') });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.tenant.create).toHaveBeenCalledTimes(1);
      expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          email: 'new@example.com',
          tenantId: 'tenant-1',
          emailVerifyTokenHash: createHash('sha256').update('verification-token').digest('hex'),
          emailVerifyTokenExpiry: expect.any(Date),
        }),
      }));
      expect(resendProvider.send).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', emailVerifyTokenHash: createHash('sha256').update('verification-token').digest('hex'), emailVerified: null },
        data: expect.objectContaining({
          emailVerificationStatus: 'SENT',
          verificationEmailFailureCode: null,
        }),
      });
    });

    it('does not create a second tenant for an already registered email', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });

      await expect(authService.register({ email: 'new@example.com', name: 'New User', password: ['Valid', 'Pass', '123!'].join('') })).rejects.toThrow();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.tenant.create).not.toHaveBeenCalled();
    });

    it('does not send an email if user creation inside the transaction fails', async () => {
      prisma.user.create.mockRejectedValue(new Error('database failure'));

      await expect(authService.register({ email: 'new@example.com', name: 'New User', password: ['Valid', 'Pass', '123!'].join('') })).rejects.toThrow('database failure');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(resendProvider.send).not.toHaveBeenCalled();
    });

    it('keeps the pending account and reports a failed email delivery', async () => {
      resendProvider.send.mockResolvedValue({ success: false, error: 'provider unavailable' });

      const result = await authService.register({ email: 'new@example.com', name: 'New User', password: ['Valid', 'Pass', '123!'].join('') });

      expect(result.emailDelivery).toBe('FAILED');
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', emailVerifyTokenHash: createHash('sha256').update('verification-token').digest('hex'), emailVerified: null },
        data: expect.objectContaining({
          emailVerificationStatus: 'FAILED',
          verificationEmailFailureCode: 'PROVIDER_UNAVAILABLE',
        }),
      });
      expect(prisma.tenant.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('resendVerificationEmail', () => {
    it('rotates the token and sends to a pending account without creating a tenant', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'pending@example.com', emailVerified: null });
      passwordService.generateVerificationToken.mockReturnValue('replacement-token');
      resendProvider.send.mockResolvedValue({ success: true });

      const result = await authService.resendVerificationEmail(' PENDING@example.com ', '127.0.0.1');

      expect(result).toEqual({ message: 'If an account needs verification, a new email will be sent.' });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', emailVerified: null },
        data: expect.objectContaining({
          emailVerifyTokenHash: createHash('sha256').update('replacement-token').digest('hex'),
          emailVerifyTokenExpiry: expect.any(Date),
        }),
      });
      expect(prisma.tenant.create).not.toHaveBeenCalled();
      expect(resendProvider.send).toHaveBeenCalledTimes(1);
    });

    it('returns the same public response for an unknown account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const result = await authService.resendVerificationEmail('missing@example.com', '127.0.0.1');

      expect(result).toEqual({ message: 'If an account needs verification, a new email will be sent.' });
      expect(resendProvider.send).not.toHaveBeenCalled();
    });

    it('does not send when the account or IP rate limit is exceeded', async () => {
      prisma.authActionRateLimit.upsert.mockResolvedValueOnce({ attempts: 4 }).mockResolvedValueOnce({ attempts: 1 });

      await expect(authService.resendVerificationEmail('pending@example.com', '127.0.0.1'))
        .rejects.toMatchObject({ status: 429, response: expect.objectContaining({ retryAfterSeconds: expect.any(Number) }) });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(resendProvider.send).not.toHaveBeenCalled();
    });

    it('enforces the IP limit independently of the account limit', async () => {
      prisma.authActionRateLimit.upsert.mockResolvedValueOnce({ attempts: 1 }).mockResolvedValueOnce({ attempts: 11 });

      await expect(authService.resendVerificationEmail('pending@example.com', '127.0.0.1'))
        .rejects.toMatchObject({ status: 429 });

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(resendProvider.send).not.toHaveBeenCalled();
    });

    it('can resend successfully after registration delivery failed without another tenant', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1', email: 'pending@example.com', emailVerified: null });
      passwordService.generateVerificationToken.mockReturnValue('replacement-token');
      resendProvider.send.mockResolvedValue({ success: true });

      await authService.resendVerificationEmail('pending@example.com', '127.0.0.1');

      expect(prisma.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ emailVerificationStatus: 'SENT', verificationEmailFailureCode: null }),
      }));
      expect(prisma.tenant.create).not.toHaveBeenCalled();
    });
  });

  it('updates successful login with a minimal select payload and emits refresh token', async () => {
    const email = 'user@example.com';

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email,
      name: 'User',
      passwordHash: 'hash',
      role: 'ADMIN',
      tenantId: 'tenant-1',
      emailVerified: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
    });
    passwordService.verifyPassword.mockResolvedValue(true);
    prisma.user.update.mockResolvedValue({ id: 'user-1' });
    jwtService.sign.mockReturnValue('token-1');

    const result = await authService.login({
      email,
      password: 'pass-123',
      ip: '127.0.0.1',
      userAgent: 'jest',
    });

    expect(result.access_token).toBe('token-1');
    expect(result.refresh_token).toBeDefined();
    expect(typeof result.refresh_token).toBe('string');
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: {
        tokenHash: expect.any(String),
        userId: 'user-1',
        familyId: expect.any(String),
        expiresAt: expect.any(Date),
        isRevoked: false,
      },
    });
  });

  it('does not issue access or refresh tokens to a new unverified account', async () => {
    const gateMetric = jest.spyOn(businessMetrics, 'recordEmailVerificationGateBlock');
    prisma.user.findUnique.mockResolvedValue({
      id: 'pending-1', email: 'pending@example.com', name: 'Pending', passwordHash: 'hash',
      role: 'ADMIN', tenantId: 'tenant-1', emailVerified: null, emailVerificationRequired: true,
      failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: null,
    });
    passwordService.verifyPassword.mockResolvedValue(true);

    await expect(authService.login({ email: 'pending@example.com', password: ['Valid', 'Pass', '123!'].join('') }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(jwtService.sign).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(gateMetric).toHaveBeenCalledWith('credentials_login');
    gateMetric.mockRestore();
  });

  it('rotates refresh token and returns new tokens on successful refresh', async () => {
    const rawRefreshToken = ['valid', 'refresh', 'fixture'].join('-');
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      tokenHash: 'hashed',
      userId: 'user-1',
      familyId: 'family-1',
      isRevoked: false,
      expiresAt: new Date(Date.now() + 100000),
    });
    prisma.refreshToken.update.mockResolvedValue({ id: 'rt-1', isRevoked: true });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      name: 'User',
      role: 'ADMIN',
      tenantId: 'tenant-1',
    });
    jwtService.sign.mockReturnValue('new-access-token');

    const result = await authService.refreshToken(rawRefreshToken);

    expect(result.access_token).toBe('new-access-token');
    expect(result.refresh_token).toBeDefined();
    expect(prisma.refreshToken.update).toHaveBeenCalledWith({
      where: { id: 'rt-1' },
      data: { isRevoked: true },
    });
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: {
        tokenHash: expect.any(String),
        userId: 'user-1',
        familyId: 'family-1',
        expiresAt: expect.any(Date),
        isRevoked: false,
      },
    });
  });

  it('does not refresh a token after verification enforcement is enabled for a pending account', async () => {
    const gateMetric = jest.spyOn(businessMetrics, 'recordEmailVerificationGateBlock');
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1', userId: 'pending-1', familyId: 'family-1', isRevoked: false,
      expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'pending-1', email: 'pending@example.com', role: 'ADMIN', tenantId: 'tenant-1',
      emailVerified: null, emailVerificationRequired: true,
    });

    await expect(authService.refreshToken('raw-refresh-token')).rejects.toBeInstanceOf(ForbiddenException);
    expect(jwtService.sign).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    expect(gateMetric).toHaveBeenCalledWith('refresh_token');
    gateMetric.mockRestore();
  });

  it('detects refresh token reuse and revokes entire token family', async () => {
    const rawRefreshToken = 'reused-token-hex';
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-old',
      tokenHash: 'hashed',
      userId: 'user-1',
      familyId: 'family-compromised',
      isRevoked: true,
      expiresAt: new Date(Date.now() + 100000),
    });

    await expect(authService.refreshToken(rawRefreshToken)).rejects.toThrow(
      new UnauthorizedException('Refresh token reuse detected. Session terminated.'),
    );

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'family-compromised' },
      data: { isRevoked: true },
    });
  });

  it('rejects expired refresh token', async () => {
    const rawRefreshToken = 'expired-token-hex';
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-expired',
      tokenHash: 'hashed',
      userId: 'user-1',
      familyId: 'family-1',
      isRevoked: false,
      expiresAt: new Date(Date.now() - 10000), // In the past
    });

    await expect(authService.refreshToken(rawRefreshToken)).rejects.toThrow(
      new UnauthorizedException('Refresh token expired'),
    );
  });

  it('revokes token family on logout', async () => {
    const rawRefreshToken = 'logout-token-hex';
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      familyId: 'family-1',
    });

    const result = await authService.logout(rawRefreshToken);

    expect(result).toEqual({ message: 'Logged out successfully' });
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'family-1' },
      data: { isRevoked: true },
    });
  });

  describe('resetPassword & account activation', () => {
    it('resets password without marking email verified', async () => {
      const token = ['reset', 'fixture', 'val'].join('-');
      const newPassword = ['Valid', 'Pass', '123!'].join('');

      prisma.user.findFirst.mockResolvedValue({
        id: 'user-1',
        email: 'user@example.com',
      });
      passwordService.validatePasswordStrength.mockResolvedValue({
        isStrong: true,
        feedback: [],
      });
      passwordService.hashPassword.mockResolvedValue('hashed-new-password');
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      const res = await authService.resetPassword(token, newPassword);

      expect(res).toEqual({ message: 'Password reset successfully' });
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          resetTokenHash: createHash('sha256').update(token).digest('hex'),
          resetTokenExpiry: { gt: expect.any(Date) },
        },
        select: { id: true, email: true },
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'user-1',
          resetTokenHash: createHash('sha256').update(token).digest('hex'),
          resetTokenExpiry: { gt: expect.any(Date) },
        },
        data: expect.objectContaining({
          passwordHash: 'hashed-new-password',
          resetToken: null,
          resetTokenHash: null,
          resetTokenExpiry: null,
        }),
      });
      const update = prisma.user.updateMany.mock.calls[0][0];
      expect(update.data).not.toHaveProperty('emailVerified');
      expect(update.data).not.toHaveProperty('emailVerifyTokenHash');
    });

    it('rejects reset password when token is invalid or expired', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        authService.resetPassword('invalid-token', ['Valid', 'Pass', '123!'].join('')),
      ).rejects.toThrow();
    });

    it('rejects reset token reuse after a concurrent consumption', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'user-1', email: 'user@example.com' });
      passwordService.validatePasswordStrength.mockResolvedValue({ isStrong: true, feedback: [] });
      passwordService.hashPassword.mockResolvedValue('hashed-new-password');
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(authService.resetPassword('used-token', ['Valid', 'Pass', '123!'].join(''))).rejects.toThrow();
    });
  });

  describe('verifyEmail', () => {
    it('consumes only a nonexpired verification token once', async () => {
      const token = ['verify', 'fixture', 'val'].join('-');
      prisma.user.findFirst.mockResolvedValue({ id: 'user-1', email: 'user@example.com' });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      await expect(authService.verifyEmail(token)).resolves.toEqual({ message: 'Email verified successfully' });
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          emailVerifyTokenHash: createHash('sha256').update(token).digest('hex'),
          emailVerifyTokenExpiry: { gt: expect.any(Date) },
          emailVerified: null,
        },
        select: { id: true, email: true },
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ emailVerifyTokenHash: createHash('sha256').update(token).digest('hex') }),
        data: expect.objectContaining({ emailVerified: expect.any(Date), emailVerifyTokenHash: null, emailVerifyTokenExpiry: null }),
      });
    });

    it('rejects verification token reuse after a concurrent consumption', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'user-1', email: 'user@example.com' });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(authService.verifyEmail('used-token')).rejects.toThrow();
    });
  });
});
