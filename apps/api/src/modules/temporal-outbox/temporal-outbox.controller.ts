import { Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { TemporalOutboxService } from './temporal-outbox.service';

@Controller('api/internal/temporal-outbox')
export class TemporalOutboxController {
  constructor(private readonly outbox: TemporalOutboxService) {}

  @Post('dispatch')
  async dispatch(@Headers('x-temporal-outbox-token') token: string | undefined): Promise<{ ok: true }> {
    const expected = process.env.TEMPORAL_OUTBOX_TOKEN;
    if (!expected || !token) throw new UnauthorizedException();
    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(token);
    if (expectedBuffer.length !== receivedBuffer.length || !timingSafeEqual(expectedBuffer, receivedBuffer)) {
      throw new UnauthorizedException();
    }
    await this.outbox.dispatchPending();
    return { ok: true };
  }
}
