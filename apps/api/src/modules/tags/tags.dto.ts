import { z } from 'zod';

// Create Tag
export const CreateTagSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  color: z.string().regex(/^#[0-9A-F]{6}$/i, 'Invalid hex color').optional(),
});

export type CreateTagInput = z.infer<typeof CreateTagSchema>;

// Update Tag
export const UpdateTagSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required').optional(),
  color: z.string().regex(/^#[0-9A-F]{6}$/i, 'Invalid hex color').optional(),
});

export type UpdateTagInput = z.infer<typeof UpdateTagSchema>;

// Tag ID
export const TagIdSchema = z.object({
  id: z.string(),
});

export type TagIdInput = z.infer<typeof TagIdSchema>;

// Assign Tag to Entity
export const AssignTagSchema = z.object({
  tagId: z.string(),
  entityId: z.string(),
  entityType: z.enum(['LEAD', 'DEAL', 'COMPANY']),
});

export type AssignTagInput = z.infer<typeof AssignTagSchema>;

// Remove Tag from Entity
export const RemoveTagSchema = z.object({
  tagId: z.string(),
  entityId: z.string(),
  entityType: z.enum(['LEAD', 'DEAL', 'COMPANY']),
});

export type RemoveTagInput = z.infer<typeof RemoveTagSchema>;

// Get Tags by Entity
export const GetEntityTagsSchema = z.object({
  entityId: z.string(),
  entityType: z.enum(['LEAD', 'DEAL', 'COMPANY']),
});

export type GetEntityTagsInput = z.infer<typeof GetEntityTagsSchema>;
