import { Injectable, UnauthorizedException, ConflictException, ForbiddenException, Logger, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, randomUUID, createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from './password.service';
import { ResendProvider } from '../email/resend.provider';
import { recordEmailVerificationGateBlock } from '../../metrics/business-metrics';

interface RegisterInput {
  email: string;
  password: string;
  name: string;
}

interface LoginInput {
  email: string;
  password: string;
  ip?: string;
  userAgent?: string;
}

interface LoginAttemptResult {
  canAttempt: boolean;
  remainingAttempts?: number;
  lockedUntil?: Date;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly MAX_LOGIN_ATTEMPTS = 5;
  private readonly LOCKOUT_DURATION = 30 * 60 * 1000; // 30 minutos
  private readonly ATTEMPT_WINDOW = 15 * 60 * 1000; // 15 minutos

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
    private readonly resendProvider: ResendProvider,
  ) { }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private hashOneTimeToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async deliverVerificationEmail(
    userId: string,
    email: string,
    token: string,
    tokenHash: string,
  ): Promise<'SENT' | 'FAILED' | 'UNKNOWN'> {
    const appUrl = process.env.APP_URL || 'http://localhost:3007';
    const verifyLink = `${appUrl}/verify-email?token=${token}`;
    let deliverySucceeded = false;
    try {
      const delivery = await this.resendProvider.send({
        to: email,
        subject: 'Verify your email — FlowForge',
        html: `<h1>Welcome to FlowForge!</h1><p>Click the link below to verify your email:</p><a href="${verifyLink}">${verifyLink}</a>`,
      });
      deliverySucceeded = delivery.success;
    } catch {
      deliverySucceeded = false;
    }

    try {
      const result = await this.prisma.user.updateMany({
        where: { id: userId, emailVerifyTokenHash: tokenHash, emailVerified: null },
        data: {
          emailVerificationStatus: deliverySucceeded ? 'SENT' : 'FAILED',
          verificationEmailLastAttemptAt: new Date(),
          verificationEmailSentAt: deliverySucceeded ? new Date() : null,
          verificationEmailFailureCode: deliverySucceeded ? null : 'PROVIDER_UNAVAILABLE',
        },
      });
      return result.count === 1 ? (deliverySucceeded ? 'SENT' : 'FAILED') : 'UNKNOWN';
    } catch {
      this.logger.error(`Verification email result could not be persisted for user ${userId}`);
      return 'UNKNOWN';
    }
  }

  private async verificationRetryAfter(email: string, ip: string): Promise<number | null> {
    const windowStart = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
    const limits = [
      { keyHash: this.hashOneTimeToken(`verify:account:${email}`), max: 3 },
      { keyHash: this.hashOneTimeToken(`verify:ip:${ip}`), max: 10 },
    ];
    const attempts = await Promise.all(limits.map(({ keyHash }) =>
      this.prisma.authActionRateLimit.upsert({
        where: { keyHash_windowStart: { keyHash, windowStart } },
        create: { keyHash, windowStart, attempts: 1 },
        update: { attempts: { increment: 1 } },
        select: { attempts: true },
      }),
    ));
    if (!attempts.some((record, index) => record.attempts > limits[index].max)) {
      return null;
    }
    return Math.max(1, Math.ceil((windowStart.getTime() + 3_600_000 - Date.now()) / 1000));
  }

  private async createRefreshTokenRecord(userId: string, familyId?: string): Promise<{ rawToken: string; expiresAt: Date }> {
    const rawToken = randomBytes(40).toString('hex');
    const tokenHash = this.hashRefreshToken(rawToken);
    const finalFamilyId = familyId || randomUUID();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await (this.prisma as any).refreshToken.create({
      data: {
        tokenHash,
        userId,
        familyId: finalFamilyId,
        expiresAt,
        isRevoked: false,
      },
    });

    return { rawToken, expiresAt };
  }

  /**
   * Registra novo usuário
   */
  async register(input: RegisterInput) {
    const { email, password, name } = input;
    const normalizedEmail = email.trim().toLowerCase();

    // Validar força da senha
    const passwordStrength = await this.passwordService.validatePasswordStrength(password);
    if (!passwordStrength.isStrong) {
      throw new BadRequestException({
        message: 'Password is too weak',
        feedback: passwordStrength.feedback,
        score: passwordStrength.score,
      });
    }

    // Verificar se email já existe
    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
      },
    });

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Hash da senha
    const passwordHash = await this.passwordService.hashPassword(password);

    // Gerar token de verificação de email
    const emailVerifyToken = this.passwordService.generateVerificationToken();
    const emailVerifyTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    // A chave única de email resolve tentativas concorrentes; a transação evita tenant órfão.
    const user = await this.prisma.$transaction(async (tx) => {
      const baseSlug = normalizedEmail.split('@')[0].replace(/[^a-z0-9]/g, '-').slice(0, 30) || 'workspace';
      const defaultTenant = await tx.tenant.create({
        data: {
          name: `${name}'s Organization`,
          slug: `${baseSlug}-${randomUUID().slice(0, 12)}`,
          plan: 'ESSENTIAL',
        },
      });

      return tx.user.create({
        data: {
          email: normalizedEmail,
          name,
          passwordHash,
          emailVerifyTokenHash: this.hashOneTimeToken(emailVerifyToken),
          emailVerifyTokenExpiry,
          emailVerified: null,
          emailVerificationRequired: true,
          role: 'ADMIN',
          tenantId: defaultTenant.id,
          failedLoginAttempts: 0,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          tenantId: true,
          emailVerified: true,
          createdAt: true,
        },
      });
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email already registered');
      }
      throw error;
    });

    this.logger.log(`User registered: ${user.email}`);

    const emailDelivery = await this.deliverVerificationEmail(
      user.id,
      user.email,
      emailVerifyToken,
      this.hashOneTimeToken(emailVerifyToken),
    );

    return {
      user,
      emailDelivery,
      message: emailDelivery === 'SENT'
        ? 'Registration successful. Please verify your email.'
        : 'Account created, but the verification email could not be sent. Please request a new email or contact support.',
    };
  }

  async resendVerificationEmail(email: string, ip: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const genericResponse = { message: 'If an account needs verification, a new email will be sent.' };

    const retryAfterSeconds = await this.verificationRetryAfter(normalizedEmail, ip);
    if (retryAfterSeconds !== null) {
      throw new HttpException({
        message: 'Too many verification requests. Try again later.',
        retryAfterSeconds,
      }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, emailVerified: true },
    });
    if (!user || user.emailVerified) {
      return genericResponse;
    }

    const token = this.passwordService.generateVerificationToken();
    const tokenHash = this.hashOneTimeToken(token);
    const rotation = await this.prisma.user.updateMany({
      where: { id: user.id, emailVerified: null },
      data: {
        emailVerifyTokenHash: tokenHash,
        emailVerifyTokenExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000),
        emailVerifyToken: null,
        emailVerificationStatus: 'PENDING',
        verificationEmailFailureCode: null,
      },
    });
    if (rotation.count !== 1) {
      return genericResponse;
    }
    await this.deliverVerificationEmail(user.id, user.email, token, tokenHash);
    return genericResponse;
  }

  /**
   * Login de usuário com rate limiting
   */
  async login(input: LoginInput) {
    const { email, password, ip, userAgent } = input;

    // Verificar rate limiting
    const attemptCheck = await this.checkLoginAttempts(email, ip);
    if (!attemptCheck.canAttempt) {
      throw new UnauthorizedException({
        message: 'Account temporarily locked due to multiple failed attempts',
        lockedUntil: attemptCheck.lockedUntil,
        remainingAttempts: 0,
      });
    }

    // Buscar usuário
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        role: true,
        tenantId: true,
        emailVerified: true,
        emailVerificationRequired: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        lastLoginAt: true,
      },
    });

    if (!user || !user.passwordHash) {
      // Registrar tentativa falha
      await this.recordLoginAttempt(email, ip, userAgent, false);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verificar se conta está bloqueada
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException({
        message: 'Account temporarily locked',
        lockedUntil: user.lockedUntil,
      });
    }

    // Verificar senha
    const isPasswordValid = await this.passwordService.verifyPassword(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      // Incrementar tentativas falhas
      const failedAttempts = user.failedLoginAttempts + 1;
      const shouldLock = failedAttempts >= this.MAX_LOGIN_ATTEMPTS;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: failedAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + this.LOCKOUT_DURATION)
            : null,
        },
        select: {
          id: true,
        },
      });

      // Registrar tentativa falha
      await this.recordLoginAttempt(email, ip, userAgent, false);

      throw new UnauthorizedException({
        message: 'Invalid credentials',
        remainingAttempts: Math.max(0, this.MAX_LOGIN_ATTEMPTS - failedAttempts),
      });
    }

    if (user.emailVerificationRequired && !user.emailVerified) {
      recordEmailVerificationGateBlock('credentials_login');
      throw new ForbiddenException('Email verification required');
    }

    // Login bem-sucedido - resetar tentativas falhas
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: ip,
      },
      select: {
        id: true,
      },
    });

    // Registrar tentativa bem-sucedida
    await this.recordLoginAttempt(email, ip, userAgent, true);

    this.logger.log(`User logged in: ${user.email}`);

    // Remover passwordHash da resposta
    const { passwordHash, failedLoginAttempts, lockedUntil, ...userWithoutSensitiveData } = user;

    // Generate JWT token
    const payload = {
      sub: user.id,
      email: user.email,
      tenantId: user.tenantId,
      role: user.role,
    };
    const access_token = this.jwtService.sign(payload);
    const { rawToken: refresh_token } = await this.createRefreshTokenRecord(user.id);

    return {
      user: userWithoutSensitiveData,
      access_token,
      refresh_token,
    };
  }

  /**
   * Renova access token via refresh token com rotação e detecção de reuso
   */
  async refreshToken(rawRefreshToken: string) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const tokenRecord = await (this.prisma as any).refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!tokenRecord) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Detecção de reutilização de token revogado (possível roubo de sessão)
    if (tokenRecord.isRevoked) {
      this.logger.warn(`Refresh token reuse detected for family: ${tokenRecord.familyId}, user: ${tokenRecord.userId}`);
      // Invalida toda a família de tokens
      await (this.prisma as any).refreshToken.updateMany({
        where: { familyId: tokenRecord.familyId },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Refresh token reuse detected. Session terminated.');
    }

    // Verificar se expirou
    if (tokenRecord.expiresAt < new Date()) {
      await (this.prisma as any).refreshToken.update({
        where: { id: tokenRecord.id },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Refresh token expired');
    }

    // Revoga o token atual (rotação)
    await (this.prisma as any).refreshToken.update({
      where: { id: tokenRecord.id },
      data: { isRevoked: true },
    });

    // Busca usuário atualizado
    const user = await this.prisma.user.findUnique({
      where: { id: tokenRecord.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        tenantId: true,
        emailVerified: true,
        emailVerificationRequired: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.emailVerificationRequired && !user.emailVerified) {
      recordEmailVerificationGateBlock('refresh_token');
      throw new ForbiddenException('Email verification required');
    }

    // Cria novo token na mesma família
    const { rawToken: newRefreshToken } = await this.createRefreshTokenRecord(
      user.id,
      tokenRecord.familyId,
    );

    // Emite novo JWT access token
    const payload = {
      sub: user.id,
      email: user.email,
      tenantId: user.tenantId,
      role: user.role,
    };
    const access_token = this.jwtService.sign(payload);

    return {
      access_token,
      refresh_token: newRefreshToken,
      user,
    };
  }

  /**
   * Revoga refresh token no logout
   */
  async logout(rawRefreshToken?: string) {
    if (rawRefreshToken) {
      const tokenHash = this.hashRefreshToken(rawRefreshToken);
      const tokenRecord = await (this.prisma as any).refreshToken.findUnique({
        where: { tokenHash },
      });

      if (tokenRecord) {
        await (this.prisma as any).refreshToken.updateMany({
          where: { familyId: tokenRecord.familyId },
          data: { isRevoked: true },
        });
      }
    }

    return { message: 'Logged out successfully' };
  }

  /**
   * Valida usuário por email (usado pelo LocalStrategy)
   */
  async validateUser(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        role: true,
        tenantId: true,
        emailVerified: true,
        emailVerificationRequired: true,
      },
    });

    if (!user || !user.passwordHash) {
      return null;
    }

    const isPasswordValid = await this.passwordService.verifyPassword(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      return null;
    }

    if (user.emailVerificationRequired && !user.emailVerified) {
      recordEmailVerificationGateBlock('local_strategy');
      return null;
    }

    const { passwordHash, ...result } = user;
    return result;
  }

  /**
   * Verifica email do usuário
   */
  async verifyEmail(token: string) {
    const tokenHash = this.hashOneTimeToken(token);
    const now = new Date();
    const user = await this.prisma.user.findFirst({
      where: {
        emailVerifyTokenHash: tokenHash,
        emailVerifyTokenExpiry: { gt: now },
        emailVerified: null,
      },
      select: {
        id: true,
        email: true,
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid verification token');
    }

    const result = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        emailVerifyTokenHash: tokenHash,
        emailVerifyTokenExpiry: { gt: now },
        emailVerified: null,
      },
      data: {
        emailVerified: now,
        emailVerificationStatus: 'VERIFIED',
        emailVerifyTokenHash: null,
        emailVerifyTokenExpiry: null,
        emailVerifyToken: null,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException('Invalid verification token');
    }

    this.logger.log(`Email verified: ${user.email}`);

    return { message: 'Email verified successfully' };
  }

  /**
   * Solicita reset de senha
   */
  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
      },
    });

    if (!user) {
      // Não revelar se email existe (segurança)
      return { message: 'If the email exists, a reset link will be sent' };
    }

    const resetToken = this.passwordService.generateResetToken();
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        resetTokenHash: this.hashOneTimeToken(resetToken),
        resetToken: null,
        resetTokenExpiry,
      },
      select: {
        id: true,
      },
    });

    this.logger.log(`Password reset requested: ${user.email}`);

    const appUrl = process.env.APP_URL || 'http://localhost:3007';
    const resetLink = `${appUrl}/reset-password?token=${resetToken}`;

    await this.resendProvider.send({
      to: user.email,
      subject: 'Password Reset — FlowForge',
      html: `<h1>Password Reset</h1><p>Click the link below to reset your password:</p><a href="${resetLink}">${resetLink}</a><p>This link expires in 1 hour.</p>`,
    });

    return { message: 'If the email exists, a reset link will be sent' };
  }

  /**
   * Reseta senha com token
   */
  async resetPassword(token: string, newPassword: string) {
    const tokenHash = this.hashOneTimeToken(token);
    const now = new Date();
    const user = await this.prisma.user.findFirst({
      where: {
        resetTokenHash: tokenHash,
        resetTokenExpiry: { gt: now },
      },
      select: {
        id: true,
        email: true,
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Validar força da nova senha
    const passwordStrength = await this.passwordService.validatePasswordStrength(newPassword);
    if (!passwordStrength.isStrong) {
      throw new BadRequestException({
        message: 'Password is too weak',
        feedback: passwordStrength.feedback,
      });
    }

    const passwordHash = await this.passwordService.hashPassword(newPassword);

    const result = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        resetTokenHash: tokenHash,
        resetTokenExpiry: { gt: now },
      },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenHash: null,
        resetTokenExpiry: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    this.logger.log(`Password reset: ${user.email}`);

    return { message: 'Password reset successfully' };
  }

  /**
   * Verifica tentativas de login (rate limiting)
   */
  private async checkLoginAttempts(email: string, ip?: string): Promise<LoginAttemptResult> {
    const windowStart = new Date(Date.now() - this.ATTEMPT_WINDOW);

    // Contar tentativas falhas recentes
    const recentAttempts = await this.prisma.loginAttempt.count({
      where: {
        OR: [
          { email: email.toLowerCase() },
          ...(ip ? [{ ip }] : []),
        ],
        success: false,
        createdAt: {
          gte: windowStart,
        },
      },
    });

    if (recentAttempts >= this.MAX_LOGIN_ATTEMPTS) {
      return {
        canAttempt: false,
        remainingAttempts: 0,
        lockedUntil: new Date(Date.now() + this.LOCKOUT_DURATION),
      };
    }

    return {
      canAttempt: true,
      remainingAttempts: this.MAX_LOGIN_ATTEMPTS - recentAttempts,
    };
  }

  /**
   * Registra tentativa de login
   */
  private async recordLoginAttempt(
    email: string,
    ip: string | undefined,
    userAgent: string | undefined,
    success: boolean,
  ) {
    try {
      await this.prisma.loginAttempt.create({
        data: {
          email: email.toLowerCase(),
          ip: ip || 'unknown',
          userAgent: userAgent || 'unknown',
          success,
        },
      });
    } catch (error) {
      this.logger.error('Failed to record login attempt', error);
    }
  }
}
