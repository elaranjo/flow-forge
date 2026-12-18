import { z } from 'zod';

// Create Note
export const CreateNoteSchema = z.object({
  content: z.string().min(1, 'Content is required'),
  entityId: z.string(),
  entityType: z.enum(['LEAD', 'DEAL', 'COMPANY', 'CONTACT']),
});

export type CreateNoteInput = z.infer<typeof CreateNoteSchema>;

// Update Note
export const UpdateNoteSchema = z.object({
  id: z.string(),
  content: z.string().min(1, 'Content is required'),
});

export type UpdateNoteInput = z.infer<typeof UpdateNoteSchema>;

// Note ID
export const NoteIdSchema = z.object({
  id: z.string(),
});

export type NoteIdInput = z.infer<typeof NoteIdSchema>;

// Get Notes by Entity
export const GetEntityNotesSchema = z.object({
  entityId: z.string(),
  entityType: z.enum(['LEAD', 'DEAL', 'COMPANY', 'CONTACT']),
});

export type GetEntityNotesInput = z.infer<typeof GetEntityNotesSchema>;
