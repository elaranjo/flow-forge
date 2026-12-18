import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateCustomFieldDefinitionInput,
  UpdateCustomFieldDefinitionInput,
  CustomFieldDefinitionIdInput,
  GetCustomFieldDefinitionsByEntityInput,
  SetCustomFieldValueInput,
  GetCustomFieldValuesInput,
  DeleteCustomFieldValueInput,
} from './custom-fields.dto';

@Injectable()
export class CustomFieldsService {
  constructor(private readonly prisma: PrismaService) {}

  // Custom Field Definitions
  async listDefinitions(tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.customFieldDefinition.findMany({
      where: { tenantId },
      orderBy: [{ entityType: 'asc' }, { order: 'asc' }],
    });
  }

  async getDefinition(input: CustomFieldDefinitionIdInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.customFieldDefinition.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
    });
  }

  async getDefinitionsByEntity(
    input: GetCustomFieldDefinitionsByEntityInput,
    tenantId: string | null,
  ) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.customFieldDefinition.findMany({
      where: {
        tenantId,
        entityType: input.entityType,
      },
      orderBy: { order: 'asc' },
    });
  }

  async createDefinition(
    input: CreateCustomFieldDefinitionInput,
    tenantId: string | null,
  ) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.customFieldDefinition.create({
      data: {
        name: input.name,
        label: input.label,
        type: input.type,
        entityType: input.entityType,
        options: input.options || undefined,
        required: input.required,
        order: input.order,
        tenantId,
      },
    });
  }

  async updateDefinition(
    input: UpdateCustomFieldDefinitionInput,
    tenantId: string | null,
  ) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.customFieldDefinition.update({
      where: {
        id: input.id,
        tenantId,
      },
      data: {
        ...(input.label && { label: input.label }),
        ...(input.options !== undefined && { options: input.options }),
        ...(input.required !== undefined && { required: input.required }),
        ...(input.order !== undefined && { order: input.order }),
      },
    });
  }

  async removeDefinition(
    input: CustomFieldDefinitionIdInput,
    tenantId: string | null,
  ) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    await this.prisma.customFieldDefinition.delete({
      where: {
        id: input.id,
        tenantId,
      },
    });

    return { success: true };
  }

  // Custom Field Values
  async setFieldValue(input: SetCustomFieldValueInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    // Verify field definition exists and belongs to tenant
    const definition = await this.prisma.customFieldDefinition.findFirst({
      where: {
        id: input.customFieldDefinitionId,
        tenantId,
        entityType: input.entityType,
      },
    });

    if (!definition) {
      throw new Error('Custom field definition not found');
    }

    const data: any = {
      value: input.value,
      customFieldDefinitionId: input.customFieldDefinitionId,
    };

    // Set the appropriate entity relation
    switch (input.entityType) {
      case 'LEAD':
        data.leadId = input.entityId;
        break;
      case 'DEAL':
        data.dealId = input.entityId;
        break;
      case 'COMPANY':
        data.companyId = input.entityId;
        break;
    }

    // Upsert: update if exists, create if not
    const where: any = {
      customFieldDefinitionId: input.customFieldDefinitionId,
    };

    switch (input.entityType) {
      case 'LEAD':
        where.leadId = input.entityId;
        break;
      case 'DEAL':
        where.dealId = input.entityId;
        break;
      case 'COMPANY':
        where.companyId = input.entityId;
        break;
    }

    return this.prisma.customFieldValue.upsert({
      where: {
        customFieldDefinitionId_leadId: input.entityType === 'LEAD' ? where : undefined,
        customFieldDefinitionId_dealId: input.entityType === 'DEAL' ? where : undefined,
        customFieldDefinitionId_companyId: input.entityType === 'COMPANY' ? where : undefined,
      },
      update: { value: input.value },
      create: data,
      include: {
        customFieldDefinition: true,
      },
    });
  }

  async getFieldValues(input: GetCustomFieldValuesInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    const where: any = {
      customFieldDefinition: { tenantId, entityType: input.entityType },
    };

    switch (input.entityType) {
      case 'LEAD':
        where.leadId = input.entityId;
        break;
      case 'DEAL':
        where.dealId = input.entityId;
        break;
      case 'COMPANY':
        where.companyId = input.entityId;
        break;
    }

    return this.prisma.customFieldValue.findMany({
      where,
      include: {
        customFieldDefinition: true,
      },
    });
  }

  async deleteFieldValue(
    input: DeleteCustomFieldValueInput,
    tenantId: string | null,
  ) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    const where: any = {
      customFieldDefinitionId: input.customFieldDefinitionId,
    };

    switch (input.entityType) {
      case 'LEAD':
        where.leadId = input.entityId;
        break;
      case 'DEAL':
        where.dealId = input.entityId;
        break;
      case 'COMPANY':
        where.companyId = input.entityId;
        break;
    }

    await this.prisma.customFieldValue.deleteMany({ where });

    return { success: true };
  }
}
