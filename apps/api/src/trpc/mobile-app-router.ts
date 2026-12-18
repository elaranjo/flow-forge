import { createTRPCRouter } from './trpc';
import { inboxRouter } from '../inbox/inbox.router';
import { tenantRouter } from '../modules/tenant/tenant.router';

export const mobileAppRouter = createTRPCRouter({
  inbox: inboxRouter,
  tenant: tenantRouter,
});

export type MobileAppRouter = typeof mobileAppRouter;
