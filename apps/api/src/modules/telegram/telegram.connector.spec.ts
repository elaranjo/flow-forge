import * as crypto from 'crypto';
import { TelegramConnector } from './telegram.connector';

/**
 * A `validateSignature` é um método puro (usa apenas `crypto` e Logger),
 * então instanciamos o connector com um PrismaService mockado.
 */
describe('TelegramConnector.validateSignature', () => {
  const prismaMock = {} as any;
  const connector = new TelegramConnector(prismaMock);

  const secretToken = crypto.randomBytes(32).toString('hex');

  it('returns true when the received token matches the configured secret', () => {
    const result = connector.validateSignature(secretToken, secretToken);
    expect(result).toBe(true);
  });

  it('returns false when the received token does not match the secret', () => {
    const receivedToken = crypto.randomBytes(32).toString('hex');
    const result = connector.validateSignature(secretToken, receivedToken);
    expect(result).toBe(false);
  });

  it('returns false when the header is absent (undefined)', () => {
    const result = connector.validateSignature(secretToken, undefined);
    expect(result).toBe(false);
  });

  it('returns false when no secret is configured (legacy environment)', () => {
    const result = connector.validateSignature(undefined, secretToken);
    expect(result).toBe(false);
  });

  it('returns false on length mismatch without throwing', () => {
    const receivedToken = crypto.randomBytes(16).toString('hex');
    const result = connector.validateSignature(secretToken, receivedToken);
    expect(result).toBe(false);
  });
});
