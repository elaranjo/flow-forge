import { z } from 'zod';
import { advancedProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { WhiteLabelService } from './white-label.service';
import { Injectable } from '@nestjs/common';

const updateBrandingSchema = z.object({
  logoUrl: z.string().url().optional(),
  faviconUrl: z.string().url().optional(),
  primaryColor: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
  secondaryColor: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
  customCss: z.string().optional(),
});

const addCustomDomainSchema = z.object({
  domain: z.string().min(3),
});

const verifyCustomDomainSchema = z.object({
  domain: z.string(),
});

const removeCustomDomainSchema = z.object({
  domain: z.string(),
});

const updateSSOSettingsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(['SAML', 'OKTA', 'AZURE_AD']).optional(),
  config: z.record(z.string(), z.any()).optional(),
});

@Injectable()
export class WhiteLabelRouter {
  constructor(private whiteLabelService: WhiteLabelService) { }

  whiteLabelRouter = createWhiteLabelRouter(this.whiteLabelService);
}

export function createWhiteLabelRouter(whiteLabelService: WhiteLabelService) {
  return createTRPCRouter({
    updateBranding: advancedProtectedProcedure
      .input(updateBrandingSchema)
      .mutation(async ({ input, ctx }) => {
        return whiteLabelService.updateBranding(ctx.tenant.id, input);
      }),

    getBranding: advancedProtectedProcedure
      .query(async ({ ctx }) => {
        return whiteLabelService.getBranding(ctx.tenant.id);
      }),

    addCustomDomain: advancedProtectedProcedure
      .input(addCustomDomainSchema)
      .mutation(async ({ input, ctx }) => {
        return whiteLabelService.addCustomDomain(ctx.tenant.id, input.domain);
      }),

    verifyCustomDomain: advancedProtectedProcedure
      .input(verifyCustomDomainSchema)
      .mutation(async ({ input, ctx }) => {
        return whiteLabelService.verifyCustomDomain(ctx.tenant.id, input.domain);
      }),

    removeCustomDomain: advancedProtectedProcedure
      .input(removeCustomDomainSchema)
      .mutation(async ({ input, ctx }) => {
        await whiteLabelService.removeCustomDomain(ctx.tenant.id, input.domain);
        return { success: true };
      }),

    getCustomDomains: advancedProtectedProcedure
      .query(async ({ ctx }) => {
        return whiteLabelService.getCustomDomains(ctx.tenant.id);
      }),

    updateSSOSettings: advancedProtectedProcedure
      .input(updateSSOSettingsSchema)
      .mutation(async ({ input, ctx }) => {
        return whiteLabelService.updateSSOSettings(ctx.tenant.id, input);
      }),

    getSSOSettings: advancedProtectedProcedure
      .query(async ({ ctx }) => {
        return whiteLabelService.getSSOSettings(ctx.tenant.id);
      }),
  });
}
