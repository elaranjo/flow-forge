import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createExpressMiddleware } from '@trpc/server/adapters/express';
import { TrpcService } from './trpc.service';
import { PrismaService } from '../prisma/prisma.service';
import type { Context } from './trpc';

@Injectable()
export class TrpcMiddleware implements NestMiddleware {
  private readonly logger = new Logger(TrpcMiddleware.name);

  constructor(
    private readonly trpcService: TrpcService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  use(req: any, res: any, next: any) {
    const trpcMiddleware = createExpressMiddleware({
      router: this.trpcService.getAppRouter(),
      createContext: async ({ req }): Promise<Context> => {
        // 1. Extract user from JWT token
        const authHeader = req.headers.authorization || '';
        const token = authHeader.replace('Bearer ', '');

        let user: any = null;
        let tenant: any = null;

        if (token && token.length > 20) {
          try {
            // Verify signature and expiry before trusting the payload
            const payload = await this.jwtService.verifyAsync<{ sub?: string }>(token);
            const userId = payload.sub; // Our JWT uses 'sub' for user ID

            // 2. Get user from database
            if (userId) {
              user = await this.prisma.user.findUnique({
                where: { id: userId },
                include: { tenant: true },
              });

              // 3. Extract tenant from user (or impersonated tenant if user is ROOT)
              if (user && user.tenantId) {
                const impersonatedTenantId =
                  (req.headers['x-impersonate-tenant-id'] as string) ||
                  (req.headers['x-tenant-id'] as string);

                if (user.role === 'ROOT' && impersonatedTenantId) {
                  const impersonated = await this.prisma.tenant.findUnique({
                    where: { id: impersonatedTenantId },
                  });
                  tenant = impersonated || (await this.prisma.tenant.findUnique({
                    where: { id: user.tenantId },
                  }));
                } else {
                  tenant = await this.prisma.tenant.findUnique({
                    where: { id: user.tenantId },
                  });
                }
              }
            }
          } catch (error) {
            this.logger.error('Error verifying token', error instanceof Error ? error.stack : String(error));
          }
        }

        return {
          prisma: this.prisma,
          req,
          user,
          tenant,
          domain: req.headers.host || null,
        };
      },
    });

    return trpcMiddleware(req, res, next);
  }
}
