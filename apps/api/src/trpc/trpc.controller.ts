import { All, Controller, Logger, Req, Res } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createExpressMiddleware } from '@trpc/server/adapters/express';
import { TrpcService } from './trpc.service';
import { PrismaService } from '../prisma/prisma.service';
import type { Context } from './trpc';

@Controller('trpc')
export class TrpcController {
  private trpcMiddleware: any;

  private readonly logger = new Logger(TrpcController.name);

  constructor(
    private readonly trpcService: TrpcService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {
    this.trpcMiddleware = createExpressMiddleware({
      router: this.trpcService.getAppRouter(),
      createContext: async ({ req }): Promise<Context> => {
        // 1. Extract user from JWT token
        const authHeader = req.headers.authorization || '';
        const token = authHeader.replace('Bearer ', '');

        this.logger.debug('Auth Debug:');
        this.logger.debug({ hasAuthHeader: !!authHeader }, 'Has auth header');
        this.logger.debug({ tokenLength: token.length }, 'Token length');

        let user: any = null;
        let tenant: any = null;

        if (token && token.length > 20) {
          try {
            // Verify signature and expiry before trusting the payload
            const payload = await this.jwtService.verifyAsync<{ sub?: string }>(token);
            const userId = payload.sub; // Our JWT uses 'sub' for user ID

            this.logger.debug({ userId }, 'User ID from token');

            // 2. Get user from database using user ID
            if (userId) {
              user = await this.prisma.user.findUnique({
                where: { id: userId },
                include: { tenant: true },
              });

              this.logger.debug({ userFound: !!user }, 'User found in DB');
              this.logger.debug({ email: user?.email }, 'User email');
              this.logger.debug({ role: user?.role }, 'User role');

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

                this.logger.debug({ tenantFound: !!tenant }, 'Tenant found');
                this.logger.debug({ tenantName: tenant?.name }, 'Tenant name');
              }
            }
          } catch (error) {
            this.logger.error({ error }, 'Error verifying token');
          }
        } else {
          this.logger.debug('No valid token provided');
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
  }

  @All('*')
  async handle(@Req() req: any, @Res() res: any) {
    if (req.method === 'OPTIONS') {
      return res.status(204).send();
    }

    return this.trpcMiddleware(req, res);
  }
}
