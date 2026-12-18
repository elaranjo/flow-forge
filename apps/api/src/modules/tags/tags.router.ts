import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import {
  CreateTagSchema,
  UpdateTagSchema,
  TagIdSchema,
  AssignTagSchema,
  RemoveTagSchema,
  GetEntityTagsSchema,
} from './tags.dto';
import type { TagsService } from './tags.service';

export const createTagsRouter = (tagsService: TagsService) =>
  createTRPCRouter({
    list: protectedProcedure.query(({ ctx }) => tagsService.list(ctx.tenant?.id ?? null)),
    
    get: protectedProcedure
      .input(TagIdSchema)
      .query(({ input, ctx }) => tagsService.get(input, ctx.tenant?.id ?? null)),
    
    create: protectedProcedure
      .input(CreateTagSchema)
      .mutation(({ input, ctx }) => tagsService.create(input, ctx.tenant?.id ?? null)),
    
    update: protectedProcedure
      .input(UpdateTagSchema)
      .mutation(({ input, ctx }) => tagsService.update(input, ctx.tenant?.id ?? null)),
    
    remove: protectedProcedure
      .input(TagIdSchema)
      .mutation(({ input, ctx }) => tagsService.remove(input, ctx.tenant?.id ?? null)),
    
    assignTag: protectedProcedure
      .input(AssignTagSchema)
      .mutation(({ input, ctx }) => tagsService.assignTag(input, ctx.tenant?.id ?? null)),
    
    removeTag: protectedProcedure
      .input(RemoveTagSchema)
      .mutation(({ input, ctx }) => tagsService.removeTag(input, ctx.tenant?.id ?? null)),
    
    getEntityTags: protectedProcedure
      .input(GetEntityTagsSchema)
      .query(({ input, ctx }) => tagsService.getEntityTags(input, ctx.tenant?.id ?? null)),
  });

export type TagsRouter = ReturnType<typeof createTagsRouter>;
