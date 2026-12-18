import { UnauthorizedException } from '@nestjs/common';
import { TemporalOutboxController } from './temporal-outbox.controller';

describe('TemporalOutboxController', () => {
  const originalToken = process.env.TEMPORAL_OUTBOX_TOKEN;
  const outbox = { dispatchPending: jest.fn() };
  const controller = new TemporalOutboxController(outbox as never);

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TEMPORAL_OUTBOX_TOKEN = 'outbox-worker-secret';
  });

  afterAll(() => {
    if (originalToken === undefined) delete process.env.TEMPORAL_OUTBOX_TOKEN;
    else process.env.TEMPORAL_OUTBOX_TOKEN = originalToken;
  });

  it('rejects a missing or invalid worker credential', async () => {
    await expect(controller.dispatch(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.dispatch('wrong')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(outbox.dispatchPending).not.toHaveBeenCalled();
  });

  it('dispatches queued commands only for the dedicated worker credential', async () => {
    outbox.dispatchPending.mockResolvedValue(undefined);

    await expect(controller.dispatch('outbox-worker-secret')).resolves.toEqual({ ok: true });

    expect(outbox.dispatchPending).toHaveBeenCalledTimes(1);
  });
});
