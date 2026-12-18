import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { getAppUrl } from '../../config/url.utils';
import { EmailMailboxService, type OAuthMailboxProvider } from './email-mailbox.service';

@Controller('api/email-mailboxes/oauth/callback')
export class EmailMailboxOAuthController {
  constructor(private readonly mailboxService: EmailMailboxService, private readonly config: ConfigService) {}

  @Get(':provider')
  async callback(
    @Param('provider') provider: string,
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Res() response: Response,
  ) {
    const appUrl = getAppUrl(this.config);
    if (error || !code || !state || !['GOOGLE', 'MICROSOFT'].includes(provider)) {
      return response.redirect(`${appUrl}/settings/integrations/email?status=failed`);
    }
    try {
      const mailbox = await this.mailboxService.completeAuthorization({ provider: provider as OAuthMailboxProvider, code, state });
      return response.redirect(`${appUrl}/settings/integrations/email?status=connected&provider=${mailbox.email}`);
    } catch {
      return response.redirect(`${appUrl}/settings/integrations/email?status=failed`);
    }
  }
}
