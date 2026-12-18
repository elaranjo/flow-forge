import { z } from 'zod';
import { CalendarProvider } from './calendar.service';

// Definir o enum CalendarProvider para uso com Zod
export const CalendarProviderEnum = z.nativeEnum(CalendarProvider);

// Schema para listar conexões
export const GetConnectionsOutputSchema = z.array(
  z.object({
    id: z.string(),
    provider: CalendarProviderEnum,
    expiresAt: z.date().nullable(),
    createdAt: z.date(),
    updatedAt: z.date(),
  })
);

// Schema para detalhes da conexão
export const ConnectionDetailSchema = z.object({
  id: z.string(),
  provider: CalendarProviderEnum,
  expiresAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

// Schema para criar uma conexão
export const CreateConnectionInputSchema = z.object({
  provider: CalendarProviderEnum,
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  expiresAt: z.date().optional(),
});

// Schema para atualizar uma conexão
export const UpdateConnectionInputSchema = z.object({
  id: z.string(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  expiresAt: z.date().optional(),
});

// Schema para excluir uma conexão
export const DeleteConnectionInputSchema = z.object({
  id: z.string(),
});

// Schema para criar URL de autorização OAuth
export const CreateAuthUrlInputSchema = z.object({
  provider: CalendarProviderEnum,
});

export const CreateAuthUrlOutputSchema = z.object({
  authUrl: z.string(),
  provider: CalendarProviderEnum,
});

// Schema para processar callback OAuth
export const HandleOAuthCallbackInputSchema = z.object({
  provider: CalendarProviderEnum,
  code: z.string(),
});

export const HandleOAuthCallbackOutputSchema = z.object({
  id: z.string(),
  provider: CalendarProviderEnum,
  expiresAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

// Schema para revogar conexão
export const RevokeConnectionInputSchema = z.object({
  provider: CalendarProviderEnum,
});

export const RevokeConnectionOutputSchema = z.object({
  id: z.string(),
  provider: CalendarProviderEnum,
});

// Calendar resources

export const CalendarResourceTypeEnum = z.enum(['PERSON', 'ROOM', 'EQUIPMENT', 'LINE']);

export const CalendarModeEnum = z.enum(['TENANT', 'USER', 'SHARED']);

export const CalendarResourceOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: CalendarResourceTypeEnum,
  calendarMode: CalendarModeEnum,
  externalCalendarId: z.string().nullable(),
  userId: z.string().nullable(),
  capacity: z.number().int(),
  durationDefaultMinutes: z.number().int().nullable(),
  active: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const CreateCalendarResourceInputSchema = z.object({
  name: z.string().min(1),
  type: CalendarResourceTypeEnum,
  calendarMode: CalendarModeEnum.optional(),
  externalCalendarId: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
  capacity: z.number().int().min(1).optional(),
  durationDefaultMinutes: z.number().int().min(1).optional(),
});

export const UpdateCalendarResourceInputSchema = z.object({
  id: z.string(),
  name: z.string().min(1).optional(),
  calendarMode: CalendarModeEnum.optional(),
  externalCalendarId: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
  capacity: z.number().int().min(1).optional(),
  durationDefaultMinutes: z.number().int().min(1).optional(),
  active: z.boolean().optional(),
});

// User calendar connections (UserCalendarConnection)

export const GetUserConnectionsOutputSchema = z.array(
  z.object({
    id: z.string(),
    provider: CalendarProviderEnum,
    primaryCalendarId: z.string().nullable(),
    expiresAt: z.date().nullable(),
    createdAt: z.date(),
    updatedAt: z.date(),
  }),
);

export const CreateUserConnectionInputSchema = z.object({
  provider: CalendarProviderEnum,
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  expiresAt: z.date().optional(),
  primaryCalendarId: z.string().optional(),
});

export const UpdateUserConnectionInputSchema = z.object({
  id: z.string(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  expiresAt: z.date().optional(),
  primaryCalendarId: z.string().nullable().optional(),
});

export const DeleteUserConnectionInputSchema = z.object({
  id: z.string(),
});
