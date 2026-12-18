import { eventBus } from './event-bus';

// Simple SSE registration helper for inbox realtime events.
// No decorators or framework-specific dependencies here.
export function registerInboxSSE(app: any, prisma: any): void {
  // Keep prisma parameter for future use; avoid unused param warnings.
  void prisma;

  app.get('/realtime/inbox', (req: any, res: any) => {
    const tenantId = req.query.tenantId as string | undefined;

    if (!tenantId) {
      res.status(400).send('Missing tenantId');
      return;
    }

    // SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const eventsToStream = ['message.created', 'message.delivery.updated', 'conversation.status'];
    const listeners = eventsToStream.map((eventName) => {
      const listener = (event: any) => {
        if (event && event.tenantId === tenantId) {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      };

      eventBus.on(eventName, listener);
      return { eventName, listener } as const;
    });

    req.on('close', () => {
      listeners.forEach(({ eventName, listener }) => {
        eventBus.off(eventName, listener);
      });
    });
  });
}
