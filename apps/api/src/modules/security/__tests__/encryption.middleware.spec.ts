import { createEncryptionMiddleware } from '../encryption.middleware';
import { EncryptionService } from '../encryption.service';
import * as crypto from 'crypto';

describe('EncryptionMiddleware', () => {
  let encryptionService: EncryptionService;
  let extension: any;

  beforeAll(() => {
    process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  });

  beforeEach(() => {
    encryptionService = new EncryptionService();
    extension = createEncryptionMiddleware(encryptionService);
  });

  const runOperation = async (model: string, operation: string, args: any, result: any) => {
    const query = jest.fn().mockResolvedValue(result);
    return extension.query.$allOperations({ model, operation, args, query });
  };

  it('should encrypt clientSecret and cert on create', async () => {
    const data = { clientSecret: 'super-secret', cert: 'cert-pem', name: 'okta' };
    const result = { id: 'p-1', ...data };

    await runOperation('SSOProvider', 'create', { data }, result);

    expect(data.clientSecret).not.toBe('super-secret');
    expect(encryptionService.isEncrypted(data.clientSecret)).toBe(true);
    expect(data.cert).not.toBe('cert-pem');
    expect(encryptionService.isEncrypted(data.cert)).toBe(true);
  });

  it('should decrypt clientSecret and cert on findUnique (round-trip)', async () => {
    const plaintextSecret = 'super-secret';
    const plaintextCert = 'cert-pem';
    const encryptedSecret = encryptionService.encrypt(plaintextSecret);
    const encryptedCert = encryptionService.encrypt(plaintextCert);

    const result = { id: 'p-1', clientSecret: encryptedSecret, cert: encryptedCert };

    const decrypted = await runOperation('SSOProvider', 'findUnique', { where: { id: 'p-1' } }, result);

    expect(decrypted.clientSecret).toBe(plaintextSecret);
    expect(decrypted.cert).toBe(plaintextCert);
  });

  it('should decrypt clientSecret and cert on findMany (round-trip)', async () => {
    const plaintextSecret = 'super-secret';
    const encryptedSecret = encryptionService.encrypt(plaintextSecret);

    const result = [
      { id: 'p-1', clientSecret: encryptedSecret, cert: null },
      { id: 'p-2', clientSecret: null, cert: null },
    ];

    const decrypted = await runOperation('SSOProvider', 'findMany', {}, result);

    expect(decrypted[0].clientSecret).toBe(plaintextSecret);
    expect(decrypted[1].clientSecret).toBeNull();
  });

  it('should not double-encrypt an already-encrypted value on update', async () => {
    const encryptedSecret = encryptionService.encrypt('super-secret');
    const data = { clientSecret: encryptedSecret };

    await runOperation('SSOProvider', 'update', { where: { id: 'p-1' }, data }, { id: 'p-1' });

    expect(data.clientSecret).toBe(encryptedSecret);
  });

  it('encrypts mailbox access and refresh tokens on create', async () => {
    const data = { accessToken: 'access-secret', refreshToken: 'refresh-secret' };

    await runOperation('EmailMailbox', 'create', { data }, { id: 'mailbox-1' });

    expect(data.accessToken).not.toBe('access-secret');
    expect(data.refreshToken).not.toBe('refresh-secret');
    expect(encryptionService.isEncrypted(data.accessToken)).toBe(true);
    expect(encryptionService.isEncrypted(data.refreshToken)).toBe(true);
  });

  it('decrypts mailbox tokens when a mailbox is loaded', async () => {
    const result = {
      id: 'mailbox-1',
      accessToken: encryptionService.encrypt('access-secret'),
      refreshToken: encryptionService.encrypt('refresh-secret'),
    };

    const mailbox = await runOperation('EmailMailbox', 'findUnique', { where: { id: 'mailbox-1' } }, result);

    expect(mailbox.accessToken).toBe('access-secret');
    expect(mailbox.refreshToken).toBe('refresh-secret');
  });

  it('encrypts tokens on update without double-encrypting existing ciphertext', async () => {
    const encryptedAccessToken = encryptionService.encrypt('access-secret');
    const data = { accessToken: 'new-access-secret', refreshToken: encryptedAccessToken };

    await runOperation('EmailMailbox', 'update', { where: { id: 'mailbox-1' }, data }, { id: 'mailbox-1' });

    expect(encryptionService.isEncrypted(data.accessToken)).toBe(true);
    expect(data.refreshToken).toBe(encryptedAccessToken);
    expect(encryptionService.decrypt(data.accessToken)).toBe('new-access-secret');
  });

  it('should not touch non-SSOProvider models', async () => {
    const data = { clientSecret: 'should-stay', cert: 'should-stay' };
    const result = { id: 'u-1', ...data };

    await runOperation('User', 'create', { data }, result);

    expect(data.clientSecret).toBe('should-stay');
    expect(data.cert).toBe('should-stay');
  });
});
