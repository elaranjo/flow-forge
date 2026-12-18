import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

/**
 * Service for managing secrets from AWS Secrets Manager or environment variables.
 *
 * Features:
 * - Fetch secrets from AWS Secrets Manager in production
 * - Fall back to environment variables in development
 * - Cache secrets to reduce API calls
 * - Support for key rotation without downtime
 *
 * Usage:
 * ```typescript
 * const encryptionKey = await this.secretsService.getSecret('ENCRYPTION_KEY');
 * ```
 *
 * Configuration:
 * - Set USE_SECRETS_MANAGER=true to enable AWS Secrets Manager
 * - Set AWS_REGION (default: us-east-1)
 * - Ensure IAM role has secretsmanager:GetSecretValue permission
 */
@Injectable()
export class SecretsService implements OnModuleInit {
  private readonly logger = new Logger(SecretsService.name);
  private cache = new Map<string, { value: string; expiresAt: number }>();
  private client: any; // SecretsManagerClient (loaded dynamically)
  private useSecretsManager: boolean;

  constructor() {
    this.useSecretsManager = process.env.USE_SECRETS_MANAGER === 'true';
  }

  async onModuleInit() {
    if (this.useSecretsManager) {
      try {
        // Dynamically import AWS SDK (optional dependency)
        // @ts-ignore - AWS SDK is an optional dependency
        const { SecretsManagerClient } = await import('@aws-sdk/client-secrets-manager');

        this.client = new SecretsManagerClient({
          region: process.env.AWS_REGION || 'us-east-1',
        });

        this.logger.log('AWS Secrets Manager client initialized');
      } catch (error) {
        this.logger.warn(
          'Failed to initialize AWS Secrets Manager. Install @aws-sdk/client-secrets-manager. ' +
          'Falling back to environment variables.'
        );
        this.useSecretsManager = false;
      }
    } else {
      this.logger.log('Using environment variables for secrets (USE_SECRETS_MANAGER=false)');
    }
  }

  /**
   * Get a secret value from AWS Secrets Manager or environment variables.
   *
   * @param secretName - Name of the secret (e.g., 'ENCRYPTION_KEY', 'prod/database/password')
   * @param cacheTtlMs - Cache duration in milliseconds (default: 5 minutes)
   * @returns Secret value as string
   * @throws Error if secret is not found
   */
  async getSecret(secretName: string, cacheTtlMs: number = 5 * 60 * 1000): Promise<string> {
    // Check cache first
    const cached = this.cache.get(secretName);
    if (cached && cached.expiresAt > Date.now()) {
      this.logger.debug(`Cache hit for secret: ${secretName}`);
      return cached.value;
    }

    let value: string;

    if (this.useSecretsManager && this.client) {
      // Fetch from AWS Secrets Manager
      value = await this.fetchFromAWS(secretName);
    } else {
      // Fall back to environment variable
      value = process.env[secretName] || '';

      if (!value) {
        throw new Error(
          `Secret "${secretName}" not found in environment variables. ` +
          `Set ${secretName} or enable USE_SECRETS_MANAGER=true.`
        );
      }

      this.logger.debug(`Loaded secret "${secretName}" from environment variable`);
    }

    // Cache the secret
    this.cache.set(secretName, {
      value,
      expiresAt: Date.now() + cacheTtlMs,
    });

    return value;
  }

  /**
   * Fetch secret from AWS Secrets Manager.
   */
  private async fetchFromAWS(secretName: string): Promise<string> {
    try {
      // @ts-ignore - AWS SDK is an optional dependency
      const { GetSecretValueCommand } = await import('@aws-sdk/client-secrets-manager');

      const command = new GetSecretValueCommand({ SecretId: secretName });
      const response = await this.client.send(command);

      if (response.SecretString) {
        this.logger.log(`Fetched secret "${secretName}" from AWS Secrets Manager`);
        return response.SecretString;
      }

      throw new Error(`Secret "${secretName}" has no SecretString value`);
    } catch (error) {
      this.logger.error(
        `Failed to fetch secret "${secretName}" from AWS Secrets Manager: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`
      );
      throw error;
    }
  }

  /**
   * Refresh a specific secret from the source (bypass cache).
   * Useful for key rotation.
   */
  async refreshSecret(secretName: string): Promise<string> {
    this.logger.log(`Refreshing secret: ${secretName}`);
    this.cache.delete(secretName);
    return this.getSecret(secretName);
  }

  /**
   * Clear all cached secrets.
   * Useful for testing or forcing a full refresh.
   */
  clearCache(): void {
    this.cache.clear();
    this.logger.log('Secrets cache cleared');
  }

  /**
   * Get cache statistics for monitoring.
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }
}
