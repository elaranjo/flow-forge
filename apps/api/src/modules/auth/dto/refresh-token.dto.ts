import { z } from 'zod';

export const RefreshTokenSchema = z.object({
  refresh_token: z.string().min(1, 'refresh_token is required'),
});

export type RefreshTokenDto = z.infer<typeof RefreshTokenSchema>;

export const LogoutDtoSchema = z.object({
  refresh_token: z.string().optional(),
});

export type LogoutDto = z.infer<typeof LogoutDtoSchema>;
