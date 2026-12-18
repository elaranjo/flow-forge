import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import type { PluginRegistryService } from './plugin-registry.service';

export const createPluginsRouter = (pluginRegistry: PluginRegistryService) =>
  createTRPCRouter({
    listAvailable: crmProtectedProcedure.query(async () => {
      const plugins = pluginRegistry.listAvailablePlugins();

      return plugins.map((plugin) => ({
        metadata: plugin.metadata,
        config: plugin.config,
      }));
    }),

    listInstalled: crmProtectedProcedure.query(async ({ ctx }) => {
      return pluginRegistry.getInstalledPlugins(ctx.tenant.id);
    }),

    install: crmProtectedProcedure
      .input(
        z.object({
          pluginId: z.string(),
          config: z.record(z.string(), z.any()).default({}),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        return pluginRegistry.installPlugin({
          pluginId: input.pluginId,
          tenantId: ctx.tenant.id,
          config: input.config,
        });
      }),

    uninstall: crmProtectedProcedure
      .input(
        z.object({
          id: z.string(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await pluginRegistry.uninstallPlugin({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
        return { success: true };
      }),

    toggle: crmProtectedProcedure
      .input(
        z.object({
          id: z.string(),
          enabled: z.boolean(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await pluginRegistry.togglePlugin({
          id: input.id,
          tenantId: ctx.tenant.id,
          enabled: input.enabled,
        });
        return { success: true };
      }),

    updateConfig: crmProtectedProcedure
      .input(
        z.object({
          id: z.string(),
          config: z.record(z.string(), z.any()),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        return pluginRegistry.updatePluginConfig({
          id: input.id,
          tenantId: ctx.tenant.id,
          config: input.config,
        });
      }),

    getPlugin: crmProtectedProcedure
      .input(
        z.object({
          pluginId: z.string(),
        }),
      )
      .query(async ({ input }) => {
        const plugin = pluginRegistry.getPlugin(input.pluginId);

        if (!plugin) {
          throw new Error('Plugin not found');
        }

        return {
          metadata: plugin.metadata,
          config: plugin.config,
        };
      }),
  });
