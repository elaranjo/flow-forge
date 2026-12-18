import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { Plugin, InstalledPlugin, PluginExecutionContext, PluginExecutionResult } from './plugin.types';

@Injectable()
export class PluginRegistryService {
  private readonly logger = new Logger(PluginRegistryService.name);
  private readonly plugins = new Map<string, Plugin>();

  constructor(private readonly prisma: PrismaService) {}

  registerPlugin(plugin: Plugin): void {
    if (this.plugins.has(plugin.metadata.id)) {
      throw new Error(`Plugin ${plugin.metadata.id} is already registered`);
    }

    this.logger.log(`Registering plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);
    this.plugins.set(plugin.metadata.id, plugin);
  }

  unregisterPlugin(pluginId: string): void {
    this.plugins.delete(pluginId);
    this.logger.log(`Unregistered plugin: ${pluginId}`);
  }

  getPlugin(pluginId: string): Plugin | undefined {
    return this.plugins.get(pluginId);
  }

  listAvailablePlugins(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  async installPlugin(data: {
    pluginId: string;
    tenantId: string;
    config: Record<string, any>;
  }): Promise<InstalledPlugin> {
    const plugin = this.getPlugin(data.pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${data.pluginId} not found`);
    }

    const validationResult = plugin.validate?.(data.config);
    if (validationResult !== undefined && validationResult !== true) {
      throw new Error(`Plugin configuration validation failed: ${validationResult}`);
    }

    if (plugin.onInstall) {
      await plugin.onInstall();
    }

    const installed = await this.prisma.workflowPlugin.create({
      data: {
        pluginId: data.pluginId,
        tenantId: data.tenantId,
        config: data.config,
        enabled: true,
      },
    });

    this.logger.log(`Installed plugin ${data.pluginId} for tenant ${data.tenantId}`);

    return {
      id: installed.id,
      pluginId: installed.pluginId,
      tenantId: installed.tenantId,
      config: installed.config as Record<string, any>,
      enabled: installed.enabled,
      installedAt: installed.createdAt,
      updatedAt: installed.updatedAt,
    };
  }

  async uninstallPlugin(data: { id: string; tenantId: string }): Promise<void> {
    const installed = await this.prisma.workflowPlugin.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!installed) {
      throw new Error('Plugin installation not found');
    }

    const plugin = this.getPlugin(installed.pluginId);
    if (plugin?.onUninstall) {
      await plugin.onUninstall();
    }

    await this.prisma.workflowPlugin.delete({
      where: { id: data.id },
    });

    this.logger.log(`Uninstalled plugin ${installed.pluginId} for tenant ${data.tenantId}`);
  }

  async getInstalledPlugins(tenantId: string): Promise<InstalledPlugin[]> {
    const installed = await this.prisma.workflowPlugin.findMany({
      where: { tenantId },
    });

    return installed.map((p) => ({
      id: p.id,
      pluginId: p.pluginId,
      tenantId: p.tenantId,
      config: p.config as Record<string, any>,
      enabled: p.enabled,
      installedAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));
  }

  async updatePluginConfig(data: {
    id: string;
    tenantId: string;
    config: Record<string, any>;
  }): Promise<InstalledPlugin> {
    const installed = await this.prisma.workflowPlugin.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!installed) {
      throw new Error('Plugin installation not found');
    }

    const plugin = this.getPlugin(installed.pluginId);
    if (plugin) {
      const validationResult = plugin.validate?.(data.config);
      if (validationResult !== undefined && validationResult !== true) {
        throw new Error(`Plugin configuration validation failed: ${validationResult}`);
      }
    }

    const updated = await this.prisma.workflowPlugin.update({
      where: { id: data.id },
      data: { config: data.config },
    });

    return {
      id: updated.id,
      pluginId: updated.pluginId,
      tenantId: updated.tenantId,
      config: updated.config as Record<string, any>,
      enabled: updated.enabled,
      installedAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async togglePlugin(data: { id: string; tenantId: string; enabled: boolean }): Promise<void> {
    await this.prisma.workflowPlugin.updateMany({
      where: { id: data.id, tenantId: data.tenantId },
      data: { enabled: data.enabled },
    });

    this.logger.log(`Plugin ${data.id} ${data.enabled ? 'enabled' : 'disabled'}`);
  }

  async executePlugin(
    pluginId: string,
    context: PluginExecutionContext,
  ): Promise<PluginExecutionResult> {
    const plugin = this.getPlugin(pluginId);
    if (!plugin) {
      return {
        success: false,
        error: `Plugin ${pluginId} not found`,
      };
    }

    const installed = await this.prisma.workflowPlugin.findFirst({
      where: {
        pluginId,
        tenantId: context.tenantId,
        enabled: true,
      },
    });

    if (!installed) {
      return {
        success: false,
        error: `Plugin ${pluginId} is not installed or enabled for this tenant`,
      };
    }

    try {
      const result = await plugin.execute({
        ...context,
        config: installed.config as Record<string, any>,
      });

      return result;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Plugin execution failed: ${message}`, error instanceof Error ? error.stack : undefined);
      return {
        success: false,
        error: message,
      };
    }
  }
}
