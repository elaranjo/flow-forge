jest.mock('@trpc/server/adapters/express', () => ({
  createExpressMiddleware: jest.fn(),
}));

import { createExpressMiddleware } from '@trpc/server/adapters/express';
import { TrpcMiddleware } from './trpc.adapter';
import type { Context } from './trpc';

describe('TrpcMiddleware', () => {
  const buildToken = (payload: object) => {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64');
    return `header.${encoded}.sig`;
  };

  const makeJwtService = (overrides: Partial<{ verifyAsync: jest.Mock }> = {}) => ({
    verifyAsync: jest.fn().mockResolvedValue({ sub: 'user-123' }),
    ...overrides,
  });

  const makePrisma = (overrides: Partial<{ user: any; tenant: any }> = {}) => ({
    user: {
      findUnique: jest.fn().mockResolvedValue({ id: 'u-1', tenantId: 't-1', tenant: { id: 't-1' } }),
    },
    tenant: {
      findUnique: jest.fn().mockResolvedValue({ id: 't-1', name: 'Tenant' }),
    },
    ...overrides,
  });

  const captureContext = (trpcService: any, prisma: any, jwtService: any) => {
    let capturedOptions: any;
    (createExpressMiddleware as jest.Mock).mockImplementation((options: any) => {
      capturedOptions = options;
      return jest.fn();
    });
    const middleware = new TrpcMiddleware(trpcService, prisma, jwtService);
    middleware.use({ headers: {} }, {}, jest.fn());
    return capturedOptions;
  };

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should call the underlying tRPC middleware', () => {
    const trpcHandler = jest.fn();
    (createExpressMiddleware as jest.Mock).mockReturnValue(trpcHandler);

    const trpcService = { getAppRouter: jest.fn().mockReturnValue({}) };
    const prisma = { user: { findUnique: jest.fn() }, tenant: { findUnique: jest.fn() } };
    const jwtService = makeJwtService();

    const middleware = new TrpcMiddleware(trpcService as any, prisma as any, jwtService as any);

    const req = { headers: {} };
    const res = {};
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(trpcHandler).toHaveBeenCalledWith(req, res, next);
    expect(trpcService.getAppRouter).toHaveBeenCalled();
  });

  it('should build context from a verified token', async () => {
    const trpcService = { getAppRouter: jest.fn().mockReturnValue({}) };
    const prisma = makePrisma();
    const jwtService = makeJwtService();

    const capturedOptions = captureContext(trpcService, prisma, jwtService);

    const req = {
      headers: {
        authorization: `Bearer ${buildToken({ sub: 'user-123' })}`,
        host: 'api.example.com',
      },
    };

    const ctx: Context = await capturedOptions.createContext({ req });

    expect(jwtService.verifyAsync).toHaveBeenCalledWith(buildToken({ sub: 'user-123' }));
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'user-123' },
      include: { tenant: true },
    });
    expect(prisma.tenant.findUnique).toHaveBeenCalledWith({
      where: { id: 't-1' },
    });
    expect(ctx.user?.id).toBe('u-1');
    expect(ctx.tenant?.id).toBe('t-1');
    expect(ctx.domain).toBe('api.example.com');
  });

  it('should not authenticate when the token signature is invalid (forged)', async () => {
    const trpcService = { getAppRouter: jest.fn().mockReturnValue({}) };
    const prisma = makePrisma();
    const jwtService = makeJwtService({
      verifyAsync: jest.fn().mockRejectedValue(new Error('invalid signature')),
    });

    jest.spyOn(console, 'error').mockImplementation(() => {});

    const capturedOptions = captureContext(trpcService, prisma, jwtService);

    const req = {
      headers: {
        authorization: `Bearer ${buildToken({ sub: 'user-123' })}`,
        host: 'api.example.com',
      },
    };

    const ctx: Context = await capturedOptions.createContext({ req });

    expect(jwtService.verifyAsync).toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
    expect(ctx.user).toBeNull();
    expect(ctx.tenant).toBeNull();
  });

  it('should not authenticate when the token is expired', async () => {
    const trpcService = { getAppRouter: jest.fn().mockReturnValue({}) };
    const prisma = makePrisma();
    const jwtService = makeJwtService({
      verifyAsync: jest.fn().mockRejectedValue(new Error('jwt expired')),
    });

    jest.spyOn(console, 'error').mockImplementation(() => {});

    const capturedOptions = captureContext(trpcService, prisma, jwtService);

    const req = {
      headers: {
        authorization: `Bearer ${buildToken({ sub: 'user-123' })}`,
        host: 'api.example.com',
      },
    };

    const ctx: Context = await capturedOptions.createContext({ req });

    expect(jwtService.verifyAsync).toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
    expect(ctx.user).toBeNull();
    expect(ctx.tenant).toBeNull();
  });
});
