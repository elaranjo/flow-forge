import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateUserSchema,
  UpdateUserParamsSchema,
  UserIdSchema,
  UserSchema,
} from './users.dto';
import type {
  CreateUserInput,
  UpdateUserParamsInput,
  User,
  UserIdInput,
} from './users.dto';
import { PasswordService } from '../auth/password.service';
import { ResendProvider } from '../email/resend.provider';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly resendProvider: ResendProvider,
  ) { }

  async list(tenantId: string): Promise<User[]> {
    const users = await this.prisma.user.findMany({ where: { tenantId } });
    return users.map((user) => UserSchema.parse(user));
  }

  async get(params: UserIdInput, tenantId: string): Promise<User> {
    const { id } = UserIdSchema.parse(params);
    const user = await this.prisma.user.findFirstOrThrow({ where: { id, tenantId } });
    return UserSchema.parse(user);
  }

  async create(data: CreateUserInput): Promise<User> {
    const parsed = CreateUserSchema.parse(data);
    const created = await this.prisma.user.create({ data: parsed as any });
    return UserSchema.parse(created);
  }

  async update(params: UpdateUserParamsInput): Promise<User> {
    const parsed = UpdateUserParamsSchema.parse(params);
    const { password, ...otherData } = parsed.data;
    let dataToUpdate: any = { ...otherData };

    if (password) {
      const passwordStrength = await this.passwordService.validatePasswordStrength(password);
      if (!passwordStrength.isStrong) {
        throw new BadRequestException({
          message: 'Password is too weak',
          feedback: passwordStrength.feedback,
        });
      }
      dataToUpdate.passwordHash = await this.passwordService.hashPassword(password);
    }

    const updated = await this.prisma.user.update({
      where: { id: parsed.id },
      data: dataToUpdate,
    });
    return UserSchema.parse(updated);
  }

  async remove(params: UserIdInput): Promise<User> {
    const { id } = UserIdSchema.parse(params);
    const removed = await this.prisma.user.delete({ where: { id } });
    return UserSchema.parse(removed);
  }

  // Custom Roles Management
  async listCustomRoles(tenantId: string) {
    return this.prisma.customRole.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: {
            users: true,
            permissions: true,
          },
        },
        permissions: {
          include: {
            permission: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getCustomRole(roleId: string) {
    return this.prisma.customRole.findUniqueOrThrow({
      where: { id: roleId },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
        users: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });
  }

  async createCustomRole(tenantId: string, data: { name: string; description?: string; permissionIds?: string[] }) {
    const role = await this.prisma.customRole.create({
      data: {
        name: data.name,
        description: data.description,
        tenantId,
        permissions: data.permissionIds
          ? {
            create: data.permissionIds.map((permissionId) => ({
              permissionId,
            })),
          }
          : undefined,
      },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
      },
    });
    return role;
  }

  async updateCustomRole(roleId: string, data: { name?: string; description?: string; permissionIds?: string[] }) {
    // If permissionIds provided, replace all permissions
    if (data.permissionIds !== undefined) {
      // Delete existing permissions
      await this.prisma.rolePermission.deleteMany({
        where: { roleId },
      });

      // Create new permissions
      if (data.permissionIds.length > 0) {
        await this.prisma.rolePermission.createMany({
          data: data.permissionIds.map((permissionId) => ({
            roleId,
            permissionId,
          })),
        });
      }
    }

    // Update role data
    return this.prisma.customRole.update({
      where: { id: roleId },
      data: {
        name: data.name,
        description: data.description,
      },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
      },
    });
  }

  async deleteCustomRole(roleId: string) {
    return this.prisma.customRole.delete({
      where: { id: roleId },
    });
  }

  // Permissions Management
  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async getPermission(permissionId: string) {
    return this.prisma.permission.findUniqueOrThrow({
      where: { id: permissionId },
    });
  }

  async createPermission(data: { name: string; description?: string; category: string }) {
    return this.prisma.permission.create({
      data,
    });
  }

  async updatePermission(permissionId: string, data: { name?: string; description?: string; category?: string }) {
    return this.prisma.permission.update({
      where: { id: permissionId },
      data,
    });
  }

  async deletePermission(permissionId: string) {
    return this.prisma.permission.delete({
      where: { id: permissionId },
    });
  }

  // User-Role Assignment
  async assignRoleToUser(userId: string, roleId: string) {
    return this.prisma.userCustomRole.create({
      data: {
        userId,
        roleId,
      },
      include: {
        role: {
          include: {
            permissions: {
              include: {
                permission: true,
              },
            },
          },
        },
      },
    });
  }

  async removeRoleFromUser(userId: string, roleId: string) {
    const userRole = await this.prisma.userCustomRole.findFirst({
      where: {
        userId,
        roleId,
      },
    });

    if (!userRole) {
      throw new Error('User role assignment not found');
    }

    return this.prisma.userCustomRole.delete({
      where: { id: userRole.id },
    });
  }

  async updateUserRoles(userId: string, roleIds: string[]) {
    // Remove existing roles
    await this.prisma.userCustomRole.deleteMany({
      where: { userId },
    });

    // Add new roles
    if (roleIds.length > 0) {
      await this.prisma.userCustomRole.createMany({
        data: roleIds.map((roleId) => ({
          userId,
          roleId,
        })),
      });
    }

    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        customRoles: {
          include: {
            role: true,
          },
        },
      },
    });
  }

  async getUserWithRoles(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        customRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  async listUsersWithRoles(tenantId: string) {
    return this.prisma.user.findMany({
      where: { tenantId },
      include: {
        customRoles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                description: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getUserAllRoles(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        customRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      user,
      role: user.role,
      customRoles: user.customRoles.map((ur) => ur.role),
      allPermissions: user.customRoles.flatMap((ur) =>
        ur.role.permissions.map((rp) => rp.permission),
      ),
    };
  }

  // Invite user - creates user directly in database
  async inviteUser(
    tenantId: string,
    email: string,
    roleIds?: string[],
    firstName?: string,
    lastName?: string
  ) {
    const name = [firstName, lastName].filter(Boolean).join(' ') || email.split('@')[0];
    
    // Generate a random temporary password
    const tempPassword = this.passwordService.generateTemporaryPassword();
    const passwordHash = await this.passwordService.hashPassword(tempPassword);

    // Create user in database
    const user = await this.prisma.user.create({
      data: {
        email,
        name,
        tenantId,
        passwordHash,
        role: 'MEMBER' as any,
        customRoles: roleIds?.length
          ? {
              create: roleIds.map((roleId) => ({
                roleId,
              })),
            }
          : undefined,
      },
    });

    // TODO: Send invitation email with temporary password
    // This would typically be handled by an email service

    const appUrl = process.env.APP_URL || 'http://localhost:3007';

    await this.resendProvider.send({
      to: user.email,
      subject: 'You\'ve been invited to FlowForge',
      html: `<h1>Welcome to FlowForge!</h1><p>An account has been created for you.</p><p>Your temporary password is: <strong>${tempPassword}</strong></p><p>Please log in at <a href="${appUrl}">${appUrl}</a> and change your password.</p>`,
    });

    return {
      success: true,
      userId: user.id,
      email: user.email,
      temporaryPassword: tempPassword, // In production, this should be sent via email only
    };
  }
}
