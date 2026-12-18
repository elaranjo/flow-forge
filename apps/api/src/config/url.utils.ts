import { ConfigService } from '@nestjs/config';

const DEV_API_PORT = '3006';
const DEV_APP_URL = 'http://localhost:3007';

function normalizeUrl(value: string): string {
  return value.replace(/\/$/, '');
}

function isProductionLike(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function getPublicApiUrl(configService: ConfigService): string {
  const apiUrl = configService.get<string>('API_URL');

  if (apiUrl) {
    return normalizeUrl(apiUrl);
  }

  if (!isProductionLike()) {
    const port = configService.get<string>('PORT') || DEV_API_PORT;
    return `http://localhost:${port}`;
  }

  throw new Error('Missing API_URL in production.');
}

export function getAppUrl(configService: ConfigService): string {
  const appUrl =
    configService.get<string>('APP_URL') ||
    configService.get<string>('NEXT_PUBLIC_APP_URL') ||
    configService.get<string>('NEXTAUTH_URL');

  if (appUrl) {
    return normalizeUrl(appUrl);
  }

  if (!isProductionLike()) {
    return DEV_APP_URL;
  }

  throw new Error('Missing APP_URL in production.');
}

export function getSamlCallbackUrl(configService: ConfigService): string {
  const callbackUrl = configService.get<string>('SAML_CALLBACK_URL');

  if (callbackUrl) {
    return normalizeUrl(callbackUrl);
  }

  return `${getPublicApiUrl(configService)}/auth/sso/saml/callback`;
}

export function getOauth2CallbackUrl(configService: ConfigService): string {
  const callbackUrl = configService.get<string>('OAUTH2_CALLBACK_URL');

  if (callbackUrl) {
    return normalizeUrl(callbackUrl);
  }

  return `${getPublicApiUrl(configService)}/auth/sso/oauth2/callback`;
}
