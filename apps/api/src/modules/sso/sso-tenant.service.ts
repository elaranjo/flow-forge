import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SSOTenantService {
  constructor(private readonly prisma: PrismaService) {}

  async getTenantBySlug(slug: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
    });

    if (!tenant) {
      throw new NotFoundException(`Tenant with slug '${slug}' not found`);
    }

    return tenant;
  }

  async getTenantByDomain(domain: string) {
    const tenantDomain = await this.prisma.tenantDomain.findUnique({
      where: { domain },
      include: { tenant: true },
    });

    if (!tenantDomain) {
      throw new NotFoundException(`Tenant with domain '${domain}' not found`);
    }

    return tenantDomain.tenant;
  }

  async getTenantById(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
    });

    if (!tenant) {
      throw new NotFoundException(`Tenant with id '${id}' not found`);
    }

    return tenant;
  }

  async resolveTenant(identifier: string): Promise<{ id: string; slug: string; name: string }> {
    // Try by ID first (if it looks like a CUID)
    if (identifier.match(/^c[a-z0-9]{24}$/i)) {
      try {
        return await this.getTenantById(identifier);
      } catch {
        // Continue to other methods
      }
    }

    // Try by domain (if it looks like a domain)
    if (identifier.includes('.')) {
      try {
        return await this.getTenantByDomain(identifier);
      } catch {
        // Continue to slug
      }
    }

    // Try by slug
    return await this.getTenantBySlug(identifier);
  }
}
