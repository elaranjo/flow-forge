import { Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CalendarService, CalendarProvider } from './calendar.service';
import { ConfigService } from '@nestjs/config';
import { getAppUrl } from '../../config/url.utils';

function resolveProvider(param: string): CalendarProvider | null {
  const normalized = param?.toUpperCase();
  if (normalized === CalendarProvider.GOOGLE) return CalendarProvider.GOOGLE;
  if (normalized === CalendarProvider.OUTLOOK) return CalendarProvider.OUTLOOK;
  return null;
}

const logger = new Logger('CalendarOAuth');

export function registerCalendarOAuthRoutes(
  httpInstance: any,
  calendarService: CalendarService,
  configService: ConfigService,
) {
  const appUrl = getAppUrl(configService);

  const buildRedirect = (status: 'success' | 'error', reason?: string) => {
    const url = new URL('/settings/integrations/calendar', appUrl);
    url.searchParams.set('status', status);
    if (status === 'error' && reason) {
      url.searchParams.set('reason', reason);
    }
    return url.toString();
  };

  httpInstance.get('/api/calendar/oauth/callback/:provider', async (req: Request, res: Response) => {
    const { provider } = req.params;
    const { code, state } = req.query;

    if (typeof code !== 'string' || typeof state !== 'string') {
      return res.redirect(buildRedirect('error', 'invalid_params'));
    }

    const providerEnum = resolveProvider(provider as string);
    if (!providerEnum) {
      return res.redirect(buildRedirect('error', 'invalid_provider'));
    }

    try {
      await calendarService.handleOAuthCallback({
        provider: providerEnum,
        code,
        tenantId: state,
      });
      return res.redirect(buildRedirect('success'));
    } catch (error) {
      logger.error('[CalendarOAuth] Failed to process callback', error instanceof Error ? error.stack : error);
      return res.redirect(buildRedirect('error', 'oauth_failed'));
    }
  });
}
