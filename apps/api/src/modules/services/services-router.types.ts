import { z } from 'zod';

const ServiceAvailabilityWindowInputSchema = z.object({
  id: z.string().cuid().optional(),
  dayOfWeek: z.number().int().min(0).max(6),
  startMinutes: z.number().int().min(0).max(24 * 60 - 1),
  endMinutes: z.number().int().min(1).max(24 * 60),
  active: z.boolean().optional(),
});

const ServiceAvailabilityWindowCreateSchema = ServiceAvailabilityWindowInputSchema.omit({ id: true });

const ServiceAvailabilityWindowOutputSchema = z.object({
  id: z.string(),
  dayOfWeek: z.number(),
  startMinutes: z.number(),
  endMinutes: z.number(),
  active: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

const ServiceBaseOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  durationMin: z.number(),
  price: z.number(),
  active: z.boolean(),
  bufferMin: z.number(),
  availableFrom: z.date().nullable(),
  availableUntil: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  availabilityWindows: z.array(ServiceAvailabilityWindowOutputSchema),
});

/**
 * Schema para listar serviços
 */
export const ListServicesInputSchema = z.object({
  activeOnly: z.boolean().optional(),
});

export const ListServicesOutputSchema = z.array(ServiceBaseOutputSchema);

/**
 * Schema para obter um serviço específico
 */
export const GetServiceInputSchema = z.object({
  id: z.string().cuid(),
});

export const GetServiceOutputSchema = ServiceBaseOutputSchema;

/**
 * Schema para criar um serviço
 */
const DateInputSchema = z
  .union([z.date(), z.string().datetime()])
  .optional()
  .nullable();

export const CreateServiceInputSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  description: z.string().max(5000).optional(),
  durationMin: z.number().int().min(1, 'Duration must be at least 1 minute'),
  price: z.number().min(0, 'Price must be non-negative'),
  bufferMin: z.number().int().min(0).optional(),
  availableFrom: DateInputSchema,
  availableUntil: DateInputSchema,
  availabilityWindows: z.array(ServiceAvailabilityWindowCreateSchema).optional(),
});

export const CreateServiceOutputSchema = ServiceBaseOutputSchema;

/**
 * Schema para atualizar um serviço
 */
export const UpdateServiceInputSchema = z.object({
  id: z.string().cuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(5000).optional().nullable(),
  durationMin: z.number().int().min(1).optional(),
  price: z.number().min(0).optional(),
  bufferMin: z.number().int().min(0).optional(),
  availableFrom: DateInputSchema,
  availableUntil: DateInputSchema,
  availabilityWindows: z.array(ServiceAvailabilityWindowInputSchema).optional(),
});

export const UpdateServiceOutputSchema = ServiceBaseOutputSchema;

/**
 * Schema para deletar um serviço
 */
export const DeleteServiceInputSchema = z.object({
  id: z.string().cuid(),
});

export const DeleteServiceOutputSchema = z.object({
  id: z.string(),
});

/**
 * Schema para alternar status ativo/inativo
 */
export const ToggleActiveInputSchema = z.object({
  id: z.string().cuid(),
});

export const ToggleActiveOutputSchema = z.object({
  id: z.string(),
  active: z.boolean(),
});

/**
 * Tipos TypeScript inferidos dos schemas
 */
export type ListServicesInput = z.infer<typeof ListServicesInputSchema>;
export type ListServicesOutput = z.infer<typeof ListServicesOutputSchema>;
export type GetServiceInput = z.infer<typeof GetServiceInputSchema>;
export type GetServiceOutput = z.infer<typeof GetServiceOutputSchema>;
export type CreateServiceInput = z.infer<typeof CreateServiceInputSchema>;
export type CreateServiceOutput = z.infer<typeof CreateServiceOutputSchema>;
export type UpdateServiceInput = z.infer<typeof UpdateServiceInputSchema>;
export type UpdateServiceOutput = z.infer<typeof UpdateServiceOutputSchema>;
export type DeleteServiceInput = z.infer<typeof DeleteServiceInputSchema>;
export type DeleteServiceOutput = z.infer<typeof DeleteServiceOutputSchema>;
export type ToggleActiveInput = z.infer<typeof ToggleActiveInputSchema>;
export type ToggleActiveOutput = z.infer<typeof ToggleActiveOutputSchema>;
