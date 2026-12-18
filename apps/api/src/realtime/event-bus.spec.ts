import { EventBus } from './event-bus';

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('EventBus', () => {
  it('should emit events to registered listeners', async () => {
    const bus = new EventBus();
    const listener = jest.fn();

    bus.on('event', listener);
    bus.emit('event', { ok: true });
    await flushMicrotasks();

    expect(listener).toHaveBeenCalledWith({ ok: true });
  });

  it('should remove listeners with off', async () => {
    const bus = new EventBus();
    const listener = jest.fn();

    bus.on('event', listener);
    bus.off('event', listener);
    bus.emit('event', { ok: true });
    await flushMicrotasks();

    expect(listener).not.toHaveBeenCalled();
  });
});
