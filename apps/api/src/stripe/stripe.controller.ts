// apps/api/src/stripe/stripe.controller.ts
import { Controller, Post, Headers, RawBodyRequest, Req, Logger, Inject } from '@nestjs/common';
import { Request } from 'express';
import { StripeService } from './stripe.service';
import { INJECT_STRIPE_SERVICE } from './stripe.provider';

@Controller('stripe')
export class StripeController {
  private readonly logger = new Logger(StripeController.name);

  constructor(
    @Inject(INJECT_STRIPE_SERVICE)
    private readonly stripeService: StripeService,
  ) {}

  @Post('webhook')
  async handleWebhook(
    @Headers('stripe-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<void> {
    if (!signature) {
      this.logger.error('Missing Stripe signature header.');
      throw new Error('Missing Stripe signature header.');
    }

    // Access the raw body
    const rawBody = req.rawBody;
    if (!rawBody) {
      this.logger.error('Missing raw body in Stripe webhook request.');
      throw new Error('Missing raw body.');
    }

    try {
      await this.stripeService.handleWebhookEvent(rawBody, signature);
      // Respond with 200 to acknowledge receipt of the event
      // NestJS will automatically send 200 if no exception is thrown
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Error processing Stripe webhook: ${message}`);
      // Respond with a 400 status code if the event cannot be processed
      // This will cause Stripe to retry the event
      throw error; // NestJS will catch and convert to 500 or appropriate HTTP error
    }
  }
}
