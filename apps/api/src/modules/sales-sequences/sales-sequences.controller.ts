import { Controller, Headers, Param, Post, Body, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { SalesSequencesService } from './sales-sequences.service';

@Controller('api/internal/sales-sequences')
export class SalesSequencesInternalController {
  constructor(private readonly sequences: SalesSequencesService) {}

  private authorize(token?: string): void {
    const expected = process.env.SEQUENCE_WORKER_TOKEN;
    if (!expected || !token) throw new UnauthorizedException();
    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(token);
    if (expectedBuffer.length !== receivedBuffer.length || !timingSafeEqual(expectedBuffer, receivedBuffer)) throw new UnauthorizedException();
  }

  @Post(':executionId/steps/:stepId/send')
  async sendStep(@Headers('x-sequence-worker-token') token: string | undefined, @Param('executionId') executionId: string, @Param('stepId') stepId: string) {
    this.authorize(token);
    const result = await this.sequences.executeStep(executionId, stepId);
    return { ok: true, result };
  }

  @Post(':executionId/finish')
  async finish(@Headers('x-sequence-worker-token') token: string | undefined, @Param('executionId') executionId: string, @Body() body: { status: 'COMPLETED' | 'CANCELLED' }) {
    this.authorize(token);
    if (!['COMPLETED', 'CANCELLED'].includes(body.status)) throw new UnauthorizedException();
    await this.sequences.finishExecution(executionId, body.status);
    return { ok: true };
  }
}
