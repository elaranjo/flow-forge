import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Lead } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const mergeableFields = ['name', 'email', 'company', 'status', 'score', 'ownerId', 'companyId', 'contactId'] as const;
export type MergeableLeadField = typeof mergeableFields[number];
export type LeadMergeChoices = Partial<Record<MergeableLeadField, 'SOURCE' | 'TARGET'>>;

@Injectable()
export class LeadMergesService {
  constructor(private readonly prisma: PrismaService) {}

  async merge(params: {
    tenantId: string;
    actorId: string;
    sourceLeadId: string;
    targetLeadId: string;
    fieldChoices?: LeadMergeChoices;
    customFieldChoices?: Record<string, 'SOURCE' | 'TARGET'>;
  }): Promise<{ sourceLeadId: string; targetLead: Lead; alreadyMerged: boolean }> {
    if (params.sourceLeadId === params.targetLeadId) throw new BadRequestException('Escolha dois leads diferentes para mesclar.');
    return this.prisma.$transaction(async (tx) => {
      const [source, target] = await Promise.all([
        tx.lead.findFirst({ where: { id: params.sourceLeadId, tenantId: params.tenantId } }),
        tx.lead.findFirst({ where: { id: params.targetLeadId, tenantId: params.tenantId } }),
      ]);
      if (!source || !target) throw new NotFoundException('Os dois leads precisam pertencer ao tenant atual.');
      const actor = await tx.user.findFirst({ where: { id: params.actorId, tenantId: params.tenantId }, select: { id: true } });
      if (!actor) throw new NotFoundException('O usuário que confirma a mesclagem não pertence ao tenant atual.');
      if (source.mergedIntoId) {
        if (source.mergedIntoId === target.id) return { sourceLeadId: source.id, targetLead: target, alreadyMerged: true };
        throw new BadRequestException('O lead de origem já foi mesclado em outro registro.');
      }
      if (target.mergedIntoId) throw new BadRequestException('O lead principal selecionado já foi mesclado.');

      const targetChanges: Prisma.LeadUpdateInput = {};
      for (const field of mergeableFields) {
        const sourceValue = source[field];
        const targetValue = target[field];
        const conflict = sourceValue != null && sourceValue !== '' && targetValue != null && targetValue !== '' && String(sourceValue) !== String(targetValue);
        if (conflict && !params.fieldChoices?.[field]) {
          throw new BadRequestException(`Escolha qual valor manter para o campo "${field}".`);
        }
        const selected = params.fieldChoices?.[field] ?? (targetValue == null || targetValue === '' ? 'SOURCE' : 'TARGET');
        if (selected === 'SOURCE' && sourceValue != null && sourceValue !== '') {
          (targetChanges as Record<string, unknown>)[field] = sourceValue;
        }
      }
      if (Object.keys(targetChanges).length) await tx.lead.update({ where: { id: target.id }, data: targetChanges });

      await Promise.all([
        tx.deal.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.task.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.note.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.attachment.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.email.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.conversation.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.emailThread.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.salesSequenceExecution.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
        tx.nextAction.updateMany({ where: { leadId: source.id }, data: { leadId: target.id } }),
      ]);

      const sourceTags = await tx.leadTag.findMany({ where: { leadId: source.id }, select: { id: true, tagId: true } });
      for (const tag of sourceTags) {
        const duplicate = await tx.leadTag.findFirst({ where: { leadId: target.id, tagId: tag.tagId }, select: { id: true } });
        if (duplicate) await tx.leadTag.delete({ where: { id: tag.id } });
        else await tx.leadTag.update({ where: { id: tag.id }, data: { leadId: target.id } });
      }

      const sourceValues = await tx.customFieldValue.findMany({ where: { leadId: source.id } });
      for (const value of sourceValues) {
        const targetValue = await tx.customFieldValue.findFirst({ where: { leadId: target.id, customFieldDefinitionId: value.customFieldDefinitionId } });
        if (!targetValue) {
          await tx.customFieldValue.update({ where: { id: value.id }, data: { leadId: target.id } });
        } else if (targetValue.value !== value.value && !params.customFieldChoices?.[value.customFieldDefinitionId]) {
          throw new BadRequestException(`Escolha qual valor manter para o campo personalizado "${value.customFieldDefinitionId}".`);
        } else if (params.customFieldChoices?.[value.customFieldDefinitionId] === 'SOURCE') {
          await tx.customFieldValue.update({ where: { id: targetValue.id }, data: { value: value.value } });
          await tx.customFieldValue.delete({ where: { id: value.id } });
        } else {
          await tx.customFieldValue.delete({ where: { id: value.id } });
        }
      }

      const now = new Date();
      await tx.lead.update({ where: { id: source.id }, data: { mergedIntoId: target.id, mergedAt: now, mergedById: params.actorId } });
      await tx.activityLog.create({
        data: {
          entityType: 'LEAD',
          entityId: target.id,
          tenantId: params.tenantId,
          userId: params.actorId,
          action: 'LEAD_MERGED',
          metadata: { sourceLeadId: source.id, targetLeadId: target.id, fieldChoices: params.fieldChoices ?? {}, customFieldChoices: params.customFieldChoices ?? {}, mergedAt: now.toISOString() },
        },
      });
      const targetLead = await tx.lead.findUniqueOrThrow({ where: { id: target.id } });
      return { sourceLeadId: source.id, targetLead, alreadyMerged: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
