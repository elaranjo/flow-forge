import { Prisma, TenantPlan, TenantStatus, UserRole } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { createHash } from 'crypto';

import { createTRPCRouter, protectedProcedure, requireRootRole, TrpcErrorCode } from '../../trpc/trpc';
import { CircuitBreakerService } from '../../common/circuit-breaker/circuit-breaker.service';
import { PasswordService } from '../auth/password.service';
import { ResendProvider } from '../email/resend.provider';

const adminProcedure = protectedProcedure.use(requireRootRole);
const hashOneTimeToken = (token: string): string => createHash('sha256').update(token).digest('hex');

const provisionTenantInput = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/i, 'Slug must contain only letters, numbers or hyphen')
    .min(3)
    .max(40),
  plan: z.nativeEnum(TenantPlan).default(TenantPlan.ESSENTIAL),
  language: z.enum(['en', 'pt', 'es']).default('pt'),
  domain: z
    .string()
    .trim()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, 'Invalid domain format')
    .toLowerCase()
    .optional(),
  adminName: z.string().trim().min(1).max(120),
  adminEmail: z.string().trim().email().toLowerCase(),
  adminPassword: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres').optional(),
  seedDefaultPipeline: z.boolean().default(true),
  sendInviteEmail: z.boolean().default(true),
});

const listTenantsInput = z
  .object({
    search: z.string().trim().min(1).max(120).optional(),
    plan: z.nativeEnum(TenantPlan).optional(),
    status: z.enum(['all', 'ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
    cursor: z.string().cuid().optional(),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .optional();

const upsertThemeSchema = z.record(z.string(), z.string()).optional();

const updateTenantInput = z.object({
  tenantId: z.string().cuid(),
  data: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      slug: z
        .string()
        .trim()
        .regex(/^[a-z0-9-]+$/i, 'Slug must contain only letters, numbers or hyphen')
        .min(3)
        .max(40)
        .optional(),
      plan: z.nativeEnum(TenantPlan).optional(),
      status: z.nativeEnum(TenantStatus).optional(),
      language: z.enum(['en', 'pt', 'es']).optional(),
      domain: z
        .string()
        .trim()
        .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, 'Invalid domain format')
        .toLowerCase()
        .optional()
        .nullable(),
      theme: upsertThemeSchema,
      companyOverview: z.string().max(1500).optional().nullable(),
      botName: z.string().max(80).optional().nullable(),
      botTone: z.string().max(200).optional().nullable(),
      botTemperament: z.string().max(200).optional().nullable(),
      businessHours: z
        .array(
          z.object({
            dayOfWeek: z.number().int().min(0).max(6),
            active: z.boolean(),
            intervals: z.array(
              z.object({
                id: z.string().optional(),
                start: z.string(),
                end: z.string(),
              }),
            ),
          }),
        )
        .optional(),
    })
    .refine((payload) => Object.keys(payload).length > 0, {
      message: 'At least one field must be provided',
      path: ['data'],
    }),
});

const createTenantInput = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/i, 'Slug must contain only letters, numbers or hyphen')
    .min(3)
    .max(40),
  plan: z.nativeEnum(TenantPlan).default(TenantPlan.ESSENTIAL),
  language: z.enum(['en', 'pt', 'es']).default('en'),
  domain: z
    .string()
    .trim()
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, 'Invalid domain format')
    .toLowerCase()
    .optional(),
  theme: upsertThemeSchema,
});

const deleteTenantInput = z.object({
  tenantId: z.string().cuid(),
});

const clientSettingsSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(120),
  logoUrl: z.string().optional().nullable(),
  primaryColor: z.string(),
  secondaryColor: z.string(),
  brandName: z.string().max(80),
  voiceTone: z.enum(['friendly', 'professional', 'enthusiastic', 'formal']),
  defaultLanguage: z.string().max(20),
  timezone: z.string().max(80),
  enabledIntegrations: z.object({
    crm: z.boolean(),
    whatsapp: z.boolean(),
    email: z.boolean(),
    support: z.boolean(),
    slack: z.boolean(),
  }),
  escalationRules: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      condition: z.enum(['time', 'intent', 'score', 'manual']),
      value: z.string(),
      action: z.enum(['transfer', 'notify', 'schedule']),
      target: z.string(),
    }),
  ),
  welcomeMessage: z.string(),
  awayMessage: z.string(),
  businessHours: z.array(
    z.object({
      day: z.string(),
      open: z.string(),
      close: z.string(),
      enabled: z.boolean(),
    }),
  ),
});

const DAY_NAMES = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];

function toClientSettings(tenant: any): Record<string, unknown> {
  const theme = (tenant.theme ?? {}) as Record<string, any>;
  return {
    id: tenant.id,
    name: tenant.name,
    logoUrl: tenant.logoUrl ?? null,
    primaryColor: theme.primaryColor ?? '#3b82f6',
    secondaryColor: theme.secondaryColor ?? '#60a5fa',
    brandName: theme.brandName ?? tenant.botName ?? tenant.name,
    voiceTone: (tenant.botTone as z.infer<typeof clientSettingsSchema>['voiceTone']) ?? 'friendly',
    defaultLanguage: (tenant.language ?? 'pt') === 'en' ? 'en-US' : tenant.language === 'es' ? 'es-ES' : 'pt-BR',
    timezone: theme.timezone ?? 'America/Sao_Paulo',
    enabledIntegrations: {
      crm: theme.enabledIntegrations?.crm ?? false,
      whatsapp: theme.enabledIntegrations?.whatsapp ?? false,
      email: theme.enabledIntegrations?.email ?? false,
      support: theme.enabledIntegrations?.support ?? false,
      slack: theme.enabledIntegrations?.slack ?? false,
    },
    escalationRules: theme.escalationRules ?? [],
    welcomeMessage: theme.welcomeMessage ?? '',
    awayMessage: theme.awayMessage ?? '',
    businessHours: (tenant.businessHours ?? []).map((slot: any) => ({
      day: DAY_NAMES[slot.dayOfWeek] ?? String(slot.dayOfWeek),
      open: slot.intervals?.[0]?.start ?? '',
      close: slot.intervals?.[0]?.end ?? '',
      enabled: slot.active ?? false,
    })),
  };
}

export function createAdminRouter(
  circuitBreakerService: CircuitBreakerService,
  passwordService?: PasswordService,
  resendProvider?: ResendProvider,
) {
  const pwdService = passwordService || new PasswordService();

  return createTRPCRouter({
    tenants: createTRPCRouter({
    list: adminProcedure.input(listTenantsInput).query(async ({ ctx, input }) => {
      const limit = input?.limit ?? 20;
      const where: Prisma.TenantWhereInput = {
        ...(input?.plan ? { plan: input.plan } : {}),
        ...(input?.status && input.status !== 'all' ? { status: input.status as TenantStatus } : {}),
      };

      if (input?.search) {
        where.OR = [
          { name: { contains: input.search, mode: Prisma.QueryMode.insensitive } },
          { slug: { contains: input.search, mode: Prisma.QueryMode.insensitive } },
          { domain: { contains: input.search, mode: Prisma.QueryMode.insensitive } },
        ];
      }

      const tenants = await ctx.prisma.tenant.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit + 1,
        cursor: input?.cursor ? { id: input.cursor } : undefined,
        include: {
          _count: {
            select: {
              users: true,
              leads: true,
              deals: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (tenants.length > limit) {
        const nextItem = tenants.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items: tenants,
        nextCursor,
      };
    }),

    get: adminProcedure.input(z.object({ tenantId: z.string().cuid() })).query(async ({ ctx, input }) => {
      const tenant = await ctx.prisma.tenant.findUnique({
        where: { id: input.tenantId },
        include: {
          domains: true,
          users: {
            select: {
              id: true,
              email: true,
              role: true,
            },
            take: 20,
          },
          _count: {
            select: {
              users: true,
              leads: true,
              deals: true,
            },
          },
        },
      });

      if (!tenant) {
        throw new Error('Tenant not found');
      }

      return tenant;
    }),

    provision: adminProcedure.input(provisionTenantInput).mutation(async ({ ctx, input }) => {
      // 1. Check if slug exists
      const existingTenant = await ctx.prisma.tenant.findUnique({
        where: { slug: input.slug.toLowerCase() },
      });
      if (existingTenant) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Slug already taken by another organization',
        });
      }

      // 2. Check if admin email exists
      const existingUser = await ctx.prisma.user.findUnique({
        where: { email: input.adminEmail.toLowerCase() },
      });
      if (existingUser) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Admin email is already registered to a user',
        });
      }

      // 3. Generate credentials and tokens
      const initialPassword = input.adminPassword || pwdService.generateTemporaryPassword();
      const passwordHash = await pwdService.hashPassword(initialPassword);
      const token = pwdService.generateResetToken();
      const tokenExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 dias
      const verificationToken = pwdService.generateVerificationToken();
      const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // 4. Atomic transaction
      const result = await ctx.prisma.$transaction(async (tx) => {
        // Create Tenant
        const tenant = await tx.tenant.create({
          data: {
            name: input.name,
            slug: input.slug.toLowerCase(),
            plan: input.plan,
            language: input.language,
            domain: input.domain ?? null,
          },
        });

        // Create Initial Admin User
        const user = await tx.user.create({
          data: {
            email: input.adminEmail.toLowerCase(),
            name: input.adminName,
            passwordHash,
            resetTokenHash: hashOneTimeToken(token),
            resetTokenExpiry: tokenExpiry,
            emailVerifyTokenHash: hashOneTimeToken(verificationToken),
            emailVerifyTokenExpiry: verificationExpiry,
            emailVerificationRequired: true,
            role: UserRole.ADMIN,
            tenantId: tenant.id,
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            tenantId: true,
            createdAt: true,
          },
        });

        // Seed default pipeline if requested
        if (input.seedDefaultPipeline) {
          const pipeline = await tx.pipeline.create({
            data: {
              name: 'Funil de Vendas Padrão',
              tenantId: tenant.id,
              isDefault: true,
            },
          });

          const defaultStages = [
            { name: 'Novo Lead', order: 0 },
            { name: 'Qualificação', order: 1 },
            { name: 'Proposta Enviada', order: 2 },
            { name: 'Negociação', order: 3 },
            { name: 'Fechado / Ganho', order: 4 },
            { name: 'Perdido', order: 5 },
          ];

          for (const stage of defaultStages) {
            await tx.pipelineStage.create({
              data: {
                name: stage.name,
                order: stage.order,
                pipelineId: pipeline.id,
              },
            });
          }
        }

        return { tenant, user };
      });

      // 5. Send Invite Email (asynchronously or non-blocking)
      const appUrl = process.env.APP_URL || 'http://localhost:3007';
      const activationLink = `${appUrl}/reset-password?token=${token}&email=${encodeURIComponent(input.adminEmail.toLowerCase())}`;
      const verificationLink = `${appUrl}/verify-email?token=${verificationToken}`;

      if (input.sendInviteEmail && resendProvider) {
        try {
          await resendProvider.send({
            to: input.adminEmail.toLowerCase(),
            subject: `Ativação da conta — ${input.name} (FlowForge)`,
            html: `<h1>Olá ${input.adminName}!</h1><p>Sua organização <strong>${input.name}</strong> foi provisionada com sucesso.</p><p>Sua senha inicial: <code>${initialPassword}</code></p><p>Defina sua senha: <a href="${activationLink}">${activationLink}</a></p><p>Confirme seu e-mail: <a href="${verificationLink}">${verificationLink}</a></p>`,
          });
        } catch (error) {
          console.error('Failed to send onboarding invite email:', error);
        }
      }

      return {
        tenant: result.tenant,
        user: result.user,
        initialPassword,
        activationLink,
        verificationLink,
      };
    }),

    listUsers: adminProcedure
      .input(z.object({ tenantId: z.string().cuid() }))
      .query(async ({ ctx, input }) => {
        return ctx.prisma.user.findMany({
          where: { tenantId: input.tenantId },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            tenantId: true,
            createdAt: true,
            lastLoginAt: true,
          },
          orderBy: { createdAt: 'asc' },
        });
      }),

    createUser: adminProcedure
      .input(
        z.object({
          tenantId: z.string().cuid(),
          name: z.string().trim().min(1).max(120),
          email: z.string().trim().email().toLowerCase(),
          role: z.nativeEnum(UserRole).default(UserRole.MEMBER),
          password: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres').optional(),
          sendInviteEmail: z.boolean().default(true),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const tenant = await ctx.prisma.tenant.findUnique({
          where: { id: input.tenantId },
        });
        if (!tenant) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Tenant não encontrado' });
        }

        const existing = await ctx.prisma.user.findUnique({
          where: { email: input.email },
        });
        if (existing) {
          throw new TRPCError({ code: 'CONFLICT', message: 'E-mail já cadastrado na plataforma' });
        }

        const initialPassword = input.password || pwdService.generateTemporaryPassword();
        const passwordHash = await pwdService.hashPassword(initialPassword);
        const token = pwdService.generateResetToken();
        const tokenExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 dias
        const verificationToken = pwdService.generateVerificationToken();
        const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const user = await ctx.prisma.user.create({
          data: {
            tenantId: input.tenantId,
            name: input.name,
            email: input.email,
            role: input.role,
            passwordHash,
            resetTokenHash: hashOneTimeToken(token),
            resetTokenExpiry: tokenExpiry,
            emailVerifyTokenHash: hashOneTimeToken(verificationToken),
            emailVerifyTokenExpiry: verificationExpiry,
            emailVerificationRequired: true,
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            tenantId: true,
            createdAt: true,
          },
        });

        const appUrl = process.env.APP_URL || 'http://localhost:3007';
        const activationLink = `${appUrl}/reset-password?token=${token}&email=${encodeURIComponent(input.email)}`;
        const verificationLink = `${appUrl}/verify-email?token=${verificationToken}`;

        if (input.sendInviteEmail && resendProvider) {
          try {
            await resendProvider.send({
              to: input.email,
              subject: `Convite de Acesso — ${tenant.name} (FlowForge)`,
              html: `<h1>Olá ${input.name}!</h1><p>Você foi convidado para a organização <strong>${tenant.name}</strong>.</p><p>Sua senha inicial: <code>${initialPassword}</code></p><p><a href="${activationLink}">Definir senha</a></p><p><a href="${verificationLink}">Confirmar e-mail</a></p>`,
            });
          } catch (e) {
            console.error('Failed to send invite email:', e);
          }
        }

        return { user, initialPassword, activationLink, verificationLink };
      }),

    updateUser: adminProcedure
      .input(
        z.object({
          tenantId: z.string().cuid(),
          userId: z.string().cuid(),
          data: z.object({
            name: z.string().trim().min(1).max(120).optional(),
            email: z.string().trim().email().toLowerCase().optional(),
            role: z.nativeEnum(UserRole).optional(),
          }),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const user = await ctx.prisma.user.findFirst({
          where: { id: input.userId, tenantId: input.tenantId },
        });
        if (!user) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Usuário não encontrado nesta organização' });
        }

        if (input.data.email && input.data.email !== user.email) {
          const emailExists = await ctx.prisma.user.findUnique({
            where: { email: input.data.email },
          });
          if (emailExists) {
            throw new TRPCError({ code: 'CONFLICT', message: 'E-mail já em uso por outro usuário' });
          }
        }

        return ctx.prisma.user.update({
          where: { id: input.userId },
          data: input.data,
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            tenantId: true,
            updatedAt: true,
          },
        });
      }),

    resetUserPassword: adminProcedure
      .input(
        z.object({
          tenantId: z.string().cuid(),
          userId: z.string().cuid(),
          newPassword: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres').optional(),
          sendEmail: z.boolean().default(false),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const user = await ctx.prisma.user.findFirst({
          where: { id: input.userId, tenantId: input.tenantId },
          include: { tenant: true },
        });
        if (!user) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Usuário não encontrado nesta organização' });
        }

        const tempPassword = input.newPassword || pwdService.generateTemporaryPassword();
        const passwordHash = await pwdService.hashPassword(tempPassword);

        await ctx.prisma.user.update({
          where: { id: input.userId },
          data: {
            passwordHash,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        });

        if (input.sendEmail && resendProvider) {
          try {
            await resendProvider.send({
              to: user.email,
              subject: `Redefinição de Senha — ${user.tenant.name} (FlowForge)`,
              html: `<h1>Olá ${user.name || 'Usuário'}</h1><p>Sua senha foi redefinida pelo administrador.</p><p>Sua nova senha de acesso é: <code>${tempPassword}</code></p>`,
            });
          } catch (e) {
            console.error('Failed to send password reset email:', e);
          }
        }

        return { success: true, tempPassword };
      }),

    deleteUser: adminProcedure
      .input(
        z.object({
          tenantId: z.string().cuid(),
          userId: z.string().cuid(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const user = await ctx.prisma.user.findFirst({
          where: { id: input.userId, tenantId: input.tenantId },
        });
        if (!user) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Usuário não encontrado nesta organização' });
        }

        return ctx.prisma.user.delete({
          where: { id: input.userId },
        });
      }),

    getSettings: adminProcedure
      .input(z.object({ tenantId: z.string().cuid() }))
      .query(async ({ ctx, input }) => {
        const tenant = await ctx.prisma.tenant.findUnique({
          where: { id: input.tenantId },
        });
        if (!tenant) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Organização não encontrada' });
        }
        return toClientSettings(tenant);
      }),

    updateSettings: adminProcedure
      .input(
        z.object({
          tenantId: z.string().cuid(),
          settings: clientSettingsSchema.omit({ id: true }),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const DAY_TO_INDEX: Record<string, number> = {
          Segunda: 0,
          'Terça': 1,
          'Quarta': 2,
          'Quinta': 3,
          'Sexta': 4,
          'Sábado': 5,
          Domingo: 6,
        };

        const businessHours = input.settings.businessHours.map((bh) => ({
          dayOfWeek: DAY_TO_INDEX[bh.day] ?? 0,
          active: bh.enabled,
          intervals:
            bh.enabled && bh.open && bh.close
              ? [{ id: 'i-0', start: bh.open, end: bh.close }]
              : [],
        }));

        const theme = {
          primaryColor: input.settings.primaryColor,
          secondaryColor: input.settings.secondaryColor,
          brandName: input.settings.brandName,
          timezone: input.settings.timezone,
          enabledIntegrations: input.settings.enabledIntegrations,
          escalationRules: input.settings.escalationRules,
          welcomeMessage: input.settings.welcomeMessage,
          awayMessage: input.settings.awayMessage,
        };

        const language = input.settings.defaultLanguage.startsWith('es')
          ? 'es'
          : input.settings.defaultLanguage.startsWith('en')
            ? 'en'
            : 'pt';

        const tenant = await ctx.prisma.tenant.update({
          where: { id: input.tenantId },
          data: {
            name: input.settings.name,
            logoUrl: input.settings.logoUrl || null,
            language,
            botTone: input.settings.voiceTone,
            businessHours,
            theme,
          },
        });

        return toClientSettings(tenant);
      }),

    create: adminProcedure.input(createTenantInput).mutation(async ({ ctx, input }) => {
      return ctx.prisma.tenant.create({
        data: {
          name: input.name,
          slug: input.slug.toLowerCase(),
          plan: input.plan,
          language: input.language,
          domain: input.domain ?? null,
          theme: input.theme ?? undefined,
        },
      });
    }),

    update: adminProcedure.input(updateTenantInput).mutation(async ({ ctx, input }) => {
      const payload = { ...input.data };

      if (payload.slug) {
        payload.slug = payload.slug.toLowerCase();
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'domain')) {
        payload.domain = payload.domain ?? null;
      }

      return ctx.prisma.tenant.update({
        where: { id: input.tenantId },
        data: payload,
      });
    }),

    softDelete: adminProcedure.input(deleteTenantInput).mutation(async ({ ctx, input }) => {
      const tenant = await ctx.prisma.tenant.findUnique({
        where: { id: input.tenantId },
      });
      if (!tenant) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Tenant não encontrado' });
      }

      return ctx.prisma.tenant.update({
        where: { id: input.tenantId },
        data: {
          status: TenantStatus.INACTIVE,
          deletedAt: new Date(),
        },
      });
    }),

    restore: adminProcedure.input(deleteTenantInput).mutation(async ({ ctx, input }) => {
      const tenant = await ctx.prisma.tenant.findUnique({
        where: { id: input.tenantId },
      });
      if (!tenant) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Tenant não encontrado' });
      }

      return ctx.prisma.tenant.update({
        where: { id: input.tenantId },
        data: {
          status: TenantStatus.ACTIVE,
          deletedAt: null,
        },
      });
    }),

    delete: adminProcedure.input(deleteTenantInput).mutation(async ({ ctx, input }) => {
      const tenantId = input.tenantId;

      return ctx.prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.findUnique({
          where: { id: tenantId },
          include: { users: { select: { id: true } } },
        });
        if (!tenant) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Tenant não encontrado' });
        }

        const userIds = tenant.users.map((u) => u.id);

        // 1. Delete AI, LLM & Agent relations
        await tx.tokenUsageLog.deleteMany({ where: { tenantId } });
        await tx.costBudget.deleteMany({ where: { tenantId } });
        await tx.agentExecution.deleteMany({ where: { tenantId } });
        await tx.agentKnowledgeBase.deleteMany({ where: { tenantId } });
        await tx.agent.deleteMany({ where: { tenantId } });

        // 2. Delete Workflows & Plugins
        await tx.workflowShare.deleteMany({ where: { tenantId } });
        await tx.workflowOwnership.deleteMany({ where: { tenantId } });
        await tx.workflowPlugin.deleteMany({ where: { tenantId } });
        await tx.workflow.deleteMany({ where: { tenantId } });

        // 3. Delete Audit & Logs & Jobs & Emails
        await tx.auditLog.deleteMany({ where: { tenantId } });
        await tx.auditLogRetentionPolicy.deleteMany({ where: { tenantId } });
        await tx.deadLetterJob.deleteMany({ where: { tenantId } });
        await tx.job.deleteMany({ where: { tenantId } });
        await tx.email.deleteMany({ where: { tenantId } });
        await tx.emailTemplate.deleteMany({ where: { tenantId } });
        await tx.notification.deleteMany({ where: { tenantId } });

        // 4. Delete Calendars
        await tx.calendarSyncConflict.deleteMany({ where: { tenantId } });
        await tx.calendarSyncChannel.deleteMany({ where: { tenantId } });
        await tx.calendarBooking.deleteMany({ where: { tenantId } });
        await tx.calendarResource.deleteMany({ where: { tenantId } });
        await tx.userCalendarConnection.deleteMany({ where: { tenantId } });
        await tx.calendarConnection.deleteMany({ where: { tenantId } });

        // 5. Delete Messaging & Connections
        await tx.instagramConnection.deleteMany({ where: { tenantId } });
        await tx.twilioWhatsAppConnection.deleteMany({ where: { tenantId } });
        await tx.whatsAppConnection.deleteMany({ where: { tenantId } });
        await tx.telegramConnection.deleteMany({ where: { tenantId } });
        await tx.service.deleteMany({ where: { tenantId } });

        // 6. Delete CRM records
        await tx.attachment.deleteMany({ where: { tenantId } });
        await tx.note.deleteMany({ where: { tenantId } });
        await tx.customFieldDefinition.deleteMany({ where: { tenantId } });
        await tx.tag.deleteMany({ where: { tenantId } });
        await tx.task.deleteMany({ where: { tenantId } });
        await tx.deal.deleteMany({ where: { tenantId } });
        await tx.lead.deleteMany({ where: { tenantId } });
        await tx.contact.deleteMany({ where: { tenantId } });
        await tx.company.deleteMany({ where: { tenantId } });

        // 7. Delete Pipelines & Stages
        const pipelines = await tx.pipeline.findMany({
          where: { tenantId },
          select: { id: true },
        });
        const pipelineIds = pipelines.map((p) => p.id);
        if (pipelineIds.length > 0) {
          await tx.pipelineStage.deleteMany({ where: { pipelineId: { in: pipelineIds } } });
          await tx.pipeline.deleteMany({ where: { id: { in: pipelineIds } } });
        }

        // 8. Delete Activity, Webhooks, Domains, Permissions, SSO, ApiKeys, OAuth
        await tx.activityLog.deleteMany({ where: { tenantId } });
        await tx.webhookEvent.deleteMany({ where: { tenantId } });
        await tx.tenantDomain.deleteMany({ where: { tenantId } });
        await tx.resourcePermission.deleteMany({ where: { tenantId } });
        await tx.customRole.deleteMany({ where: { tenantId } });
        await tx.userProfile.deleteMany({ where: { tenantId } });
        await tx.userGroup.deleteMany({ where: { tenantId } });
        if (userIds.length > 0) {
          await tx.sSOSession.deleteMany({ where: { userId: { in: userIds } } });
        }
        await tx.sSOProvider.deleteMany({ where: { tenantId } });
        await tx.apiKey.deleteMany({ where: { tenantId } });
        await tx.oAuthConnection.deleteMany({ where: { tenantId } });

        // 9. Delete Users
        await tx.user.deleteMany({ where: { tenantId } });

        // 10. Delete Tenant
        return tx.tenant.delete({
          where: { id: tenantId },
        });
      });
    }),
  }),

  circuitBreakers: createTRPCRouter({
    list: adminProcedure.query(async () => {
      // Return all circuit breaker stats
      return circuitBreakerService.getAll();
    }),

    get: adminProcedure
      .input(z.object({ name: z.string().min(1) }))
      .query(async ({ input }) => {
        const stats = circuitBreakerService.get(input.name);
        if (!stats) {
          throw new Error(`Circuit breaker "${input.name}" not found`);
        }
        return stats;
      }),

    reset: adminProcedure
      .input(z.object({ name: z.string().min(1) }))
      .mutation(async ({ input }) => {
        circuitBreakerService.reset(input.name);
        return {
          success: true,
          message: `Circuit breaker "${input.name}" has been reset to CLOSED state`,
        };
      }),

    resetAll: adminProcedure.mutation(async () => {
      circuitBreakerService.resetAll();
      const stats = circuitBreakerService.getAll();
      return {
        success: true,
        message: `All ${stats.length} circuit breakers have been reset to CLOSED state`,
        count: stats.length,
      };
    }),
  }),

  clients: createTRPCRouter({
    get: adminProcedure.query(async ({ ctx }) => {
      const tenant = await ctx.prisma.tenant.findUnique({
        where: { id: ctx.tenant.id },
      });
      if (!tenant) {
        throw new Error('Tenant not found');
      }
      return toClientSettings(tenant);
    }),

    update: adminProcedure.input(clientSettingsSchema).mutation(async ({ ctx, input }) => {
      const DAY_TO_INDEX: Record<string, number> = {
        Segunda: 0,
        'Terça': 1,
        'Quarta': 2,
        'Quinta': 3,
        'Sexta': 4,
        'Sábado': 5,
        Domingo: 6,
      };

      const businessHours = input.businessHours.map((bh) => ({
        dayOfWeek: DAY_TO_INDEX[bh.day] ?? 0,
        active: bh.enabled,
        intervals:
          bh.enabled && bh.open && bh.close
            ? [{ id: 'i-0', start: bh.open, end: bh.close }]
            : [],
      }));

      const theme = {
        primaryColor: input.primaryColor,
        secondaryColor: input.secondaryColor,
        brandName: input.brandName,
        timezone: input.timezone,
        enabledIntegrations: input.enabledIntegrations,
        escalationRules: input.escalationRules,
        welcomeMessage: input.welcomeMessage,
        awayMessage: input.awayMessage,
      };

      const language = input.defaultLanguage.startsWith('es')
        ? 'es'
        : input.defaultLanguage.startsWith('en')
          ? 'en'
          : 'pt';

      const tenant = await ctx.prisma.tenant.update({
        where: { id: ctx.tenant.id },
        data: {
          name: input.name,
          logoUrl: input.logoUrl || null,
          language,
          botTone: input.voiceTone,
          businessHours,
          theme,
        },
      });

      return toClientSettings(tenant);
    }),
  }),
});
}

export type AdminRouter = ReturnType<typeof createAdminRouter>;
