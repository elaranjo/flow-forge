import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import {
  CreateCustomFieldDefinitionSchema,
  UpdateCustomFieldDefinitionSchema,
  CustomFieldDefinitionIdSchema,
  GetCustomFieldDefinitionsByEntitySchema,
  SetCustomFieldValueSchema,
  GetCustomFieldValuesSchema,
  DeleteCustomFieldValueSchema,
} from './custom-fields.dto';
import type { CustomFieldsService } from './custom-fields.service';

export const createCustomFieldsRouter = (customFieldsService: CustomFieldsService) =>
  createTRPCRouter({
    // Definitions
    listDefinitions: protectedProcedure.query(({ ctx }) =>
      customFieldsService.listDefinitions(ctx.tenant?.id ?? null)
    ),

    getDefinition: protectedProcedure
      .input(CustomFieldDefinitionIdSchema)
      .query(({ input, ctx }) =>
        customFieldsService.getDefinition(input, ctx.tenant?.id ?? null)
      ),

    getDefinitionsByEntity: protectedProcedure
      .input(GetCustomFieldDefinitionsByEntitySchema)
      .query(({ input, ctx }) =>
        customFieldsService.getDefinitionsByEntity(input, ctx.tenant?.id ?? null)
      ),

    createDefinition: protectedProcedure
      .input(CreateCustomFieldDefinitionSchema)
      .mutation(({ input, ctx }) =>
        customFieldsService.createDefinition(input, ctx.tenant?.id ?? null)
      ),

    updateDefinition: protectedProcedure
      .input(UpdateCustomFieldDefinitionSchema)
      .mutation(({ input, ctx }) =>
        customFieldsService.updateDefinition(input, ctx.tenant?.id ?? null)
      ),

    removeDefinition: protectedProcedure
      .input(CustomFieldDefinitionIdSchema)
      .mutation(({ input, ctx }) =>
        customFieldsService.removeDefinition(input, ctx.tenant?.id ?? null)
      ),

    // Values
    setFieldValue: protectedProcedure
      .input(SetCustomFieldValueSchema)
      .mutation(({ input, ctx }) =>
        customFieldsService.setFieldValue(input, ctx.tenant?.id ?? null)
      ),

    getFieldValues: protectedProcedure
      .input(GetCustomFieldValuesSchema)
      .query(({ input, ctx }) =>
        customFieldsService.getFieldValues(input, ctx.tenant?.id ?? null)
      ),

    deleteFieldValue: protectedProcedure
      .input(DeleteCustomFieldValueSchema)
      .mutation(({ input, ctx }) =>
        customFieldsService.deleteFieldValue(input, ctx.tenant?.id ?? null)
      ),
  });

export type CustomFieldsRouter = ReturnType<typeof createCustomFieldsRouter>;
