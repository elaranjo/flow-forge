import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';

export const LeadAssignmentPolicyInputSchema = z.object({
  enabled: z.boolean(),
  eligibleUserIds: z.array(z.string().min(1)).max(500),
});

const assignableRoles: UserRole[] = [UserRole.ADMIN, UserRole.MANAGER, UserRole.MEMBER];

@Injectable()
export class LeadAssignmentService {
  constructor(private readonly prisma: PrismaService) {}

  async runAtomically<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      } catch (error) {
        const databaseError = error as { code?: string; meta?: { code?: string }; cause?: { code?: string } };
        const retryableConflict = databaseError?.code === 'P2034'
          || ['40001', '40P01'].includes(databaseError?.meta?.code ?? '')
          || ['40001', '40P01'].includes(databaseError?.cause?.code ?? '');
        if (!retryableConflict || attempt >= 8) throw error;
        const exponentialDelay = Math.min(5 * 2 ** attempt, 100);
        const jitter = Math.floor(Math.random() * exponentialDelay);
        await new Promise((resolve) => setTimeout(resolve, exponentialDelay + jitter));
      }
    }
  }

  async getPolicy(tenantId: string) {
    const [policy, eligibleUsers, unassigned] = await Promise.all([
      this.prisma.leadAssignmentPolicy.findUnique({
        where: { tenantId },
        include: { members: { orderBy: { position: 'asc' }, include: { user: { select: { id: true, name: true, email: true, role: true } } } } },
      }),
      this.prisma.user.findMany({
        where: { tenantId, role: { in: assignableRoles }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] },
        select: { id: true, name: true, email: true, role: true },
        orderBy: [{ name: 'asc' }, { email: 'asc' }],
      }),
      this.prisma.lead.count({ where: { tenantId, ownerId: null, mergedIntoId: null } }),
    ]);
    return {
      enabled: policy?.enabled ?? false,
      cursor: policy?.cursor ?? 0,
      eligibleUsers: eligibleUsers.map((user) => ({ ...user, selected: policy?.members.some((member) => member.userId === user.id) ?? false })),
      ineligibleConfiguredUsers: policy?.members.filter((member) => !assignableRoles.includes(member.user.role)).map((member) => ({ id: member.user.id, email: member.user.email })),
      unassignedLeadCount: unassigned,
    };
  }

  async savePolicy(tenantId: string, input: unknown) {
    const parsed = LeadAssignmentPolicyInputSchema.parse(input);
    const ids = [...new Set(parsed.eligibleUserIds)];
    if (ids.length !== parsed.eligibleUserIds.length) throw new BadRequestException('A lista de responsáveis contém usuários repetidos.');
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, tenantId, role: { in: assignableRoles }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] },
      select: { id: true },
    });
    if (users.length !== ids.length) throw new BadRequestException('Todos os responsáveis precisam ser usuários elegíveis do mesmo tenant.');
    if (parsed.enabled && ids.length === 0) throw new BadRequestException('Selecione ao menos um responsável para habilitar o rodízio.');

    return this.runAtomically(async (tx) => {
      const policy = await tx.leadAssignmentPolicy.upsert({
        where: { tenantId },
        create: { tenantId, enabled: parsed.enabled },
        update: { enabled: parsed.enabled },
      });
      await tx.leadAssignmentMember.deleteMany({ where: { policyId: policy.id } });
      if (ids.length) {
        await tx.leadAssignmentMember.createMany({ data: ids.map((userId, position) => ({ policyId: policy.id, userId, position })) });
      }
      const nextCursor = ids.length ? policy.cursor % ids.length : 0;
      return tx.leadAssignmentPolicy.update({
        where: { id: policy.id },
        data: { cursor: nextCursor },
        include: { members: { orderBy: { position: 'asc' }, include: { user: { select: { id: true, name: true, email: true, role: true } } } } },
      });
    });
  }

  async resolveOwner(tx: Prisma.TransactionClient, tenantId: string, requestedOwnerId?: string | null): Promise<{ ownerId: string | null; automaticallyAssigned: boolean }> {
    if (requestedOwnerId) {
      const requested = await tx.user.findFirst({ where: { id: requestedOwnerId, tenantId, role: { in: assignableRoles }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] }, select: { id: true } });
      if (!requested) throw new BadRequestException('O responsável precisa ser um usuário elegível do mesmo tenant.');
      return { ownerId: requested.id, automaticallyAssigned: false };
    }

    const [lockedPolicy] = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT "id" FROM "LeadAssignmentPolicy" WHERE "tenantId" = ${tenantId} FOR UPDATE
    `);
    if (!lockedPolicy) return { ownerId: null, automaticallyAssigned: false };
    const policy = await tx.leadAssignmentPolicy.findUnique({
      where: { tenantId },
      include: { members: { orderBy: { position: 'asc' }, include: { user: { select: { id: true, role: true, tenantId: true, lockedUntil: true } } } } },
    });
    if (!policy?.enabled) return { ownerId: null, automaticallyAssigned: false };
    const eligible = policy.members.filter((member) => member.user.tenantId === tenantId && assignableRoles.includes(member.user.role) && (!member.user.lockedUntil || member.user.lockedUntil <= new Date()));
    if (!eligible.length) return { ownerId: null, automaticallyAssigned: false };
    const [advancedPolicy] = await tx.$queryRaw<Array<{ cursor: number }>>(Prisma.sql`
      UPDATE "LeadAssignmentPolicy"
      SET "cursor" = ("cursor" + 1) % ${eligible.length}
      WHERE "id" = ${policy.id}
      RETURNING "cursor"
    `);
    if (!advancedPolicy) throw new NotFoundException('A política de atribuição foi removida durante a operação.');
    const offset = (advancedPolicy.cursor + eligible.length - 1) % eligible.length;
    const selected = eligible[offset];
    return { ownerId: selected.userId, automaticallyAssigned: true };
  }

  async validateOwner(tenantId: string, ownerId: string) {
    const owner = await this.prisma.user.findFirst({ where: { id: ownerId, tenantId, role: { in: assignableRoles }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] }, select: { id: true } });
    if (!owner) throw new NotFoundException('Responsável não encontrado entre os usuários elegíveis deste tenant.');
    return owner.id;
  }
}
