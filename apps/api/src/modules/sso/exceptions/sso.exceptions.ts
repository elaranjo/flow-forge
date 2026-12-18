import { HttpException, HttpStatus } from '@nestjs/common';

export class SSOProviderNotFoundException extends HttpException {
  constructor(provider?: string) {
    super(
      {
        statusCode: HttpStatus.NOT_FOUND,
        message: provider
          ? `SSO provider '${provider}' not found or disabled`
          : 'SSO provider not found or disabled',
        error: 'SSO_PROVIDER_NOT_FOUND',
      },
      HttpStatus.NOT_FOUND,
    );
  }
}

export class SSOConfigurationException extends HttpException {
  constructor(message: string) {
    super(
      {
        statusCode: HttpStatus.BAD_REQUEST,
        message: `SSO configuration error: ${message}`,
        error: 'SSO_CONFIGURATION_ERROR',
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class SSOAuthenticationException extends HttpException {
  constructor(message: string, details?: any) {
    super(
      {
        statusCode: HttpStatus.UNAUTHORIZED,
        message: `SSO authentication failed: ${message}`,
        error: 'SSO_AUTHENTICATION_FAILED',
        details,
      },
      HttpStatus.UNAUTHORIZED,
    );
  }
}

export class SSOJITProvisioningException extends HttpException {
  constructor(message: string) {
    super(
      {
        statusCode: HttpStatus.FORBIDDEN,
        message: `JIT provisioning failed: ${message}`,
        error: 'SSO_JIT_PROVISIONING_FAILED',
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

export class SSOSessionExpiredException extends HttpException {
  constructor() {
    super(
      {
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'SSO session has expired',
        error: 'SSO_SESSION_EXPIRED',
      },
      HttpStatus.UNAUTHORIZED,
    );
  }
}
