import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import {
  CreateNoteSchema,
  UpdateNoteSchema,
  NoteIdSchema,
  GetEntityNotesSchema,
} from './notes.dto';
import type { NotesService } from './notes.service';

export const createNotesRouter = (notesService: NotesService) =>
  createTRPCRouter({
    list: protectedProcedure.query(({ ctx }) => notesService.list(ctx.tenant?.id ?? null)),
    
    get: protectedProcedure
      .input(NoteIdSchema)
      .query(({ input, ctx }) => notesService.get(input, ctx.tenant?.id ?? null)),
    
    create: protectedProcedure
      .input(CreateNoteSchema)
      .mutation(({ input, ctx }) => 
        notesService.create(input, ctx.tenant?.id ?? null, ctx.user?.id ?? null)
      ),
    
    update: protectedProcedure
      .input(UpdateNoteSchema)
      .mutation(({ input, ctx }) => 
        notesService.update(input, ctx.tenant?.id ?? null, ctx.user?.id ?? null)
      ),
    
    remove: protectedProcedure
      .input(NoteIdSchema)
      .mutation(({ input, ctx }) => 
        notesService.remove(input, ctx.tenant?.id ?? null, ctx.user?.id ?? null)
      ),
    
    getEntityNotes: protectedProcedure
      .input(GetEntityNotesSchema)
      .query(({ input, ctx }) => notesService.getEntityNotes(input, ctx.tenant?.id ?? null)),
  });

export type NotesRouter = ReturnType<typeof createNotesRouter>;
