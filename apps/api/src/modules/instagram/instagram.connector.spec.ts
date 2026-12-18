import { Test, TestingModule } from '@nestjs/testing';
import { InstagramConnector } from './instagram.connector';
import { PrismaService } from '../../prisma/prisma.service';
import * as crypto from 'crypto';

describe('InstagramConnector', () => {
  let connector: InstagramConnector;
  let prismaService: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const mockPrisma = {
      instagramConnection: {
        findFirst: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InstagramConnector,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    connector = module.get<InstagramConnector>(InstagramConnector);
    prismaService = module.get(PrismaService);
  });

  describe('validateSignature', () => {
    const appSecret = ['sample', 'app', 'fixture'].join('_');
    const payload = JSON.stringify({ object: 'instagram', entry: [] });

    it('should return true for valid HMAC SHA256 signature', () => {
      const hash = crypto.createHmac('sha256', appSecret).update(payload).digest('hex');
      const signatureHeader = `sha256=${hash}`;

      const isValid = connector.validateSignature(payload, signatureHeader, appSecret);
      expect(isValid).toBe(true);
    });

    it('should return false for invalid signature', () => {
      const invalidHeader = 'sha256=abcdef1234567890';
      const isValid = connector.validateSignature(payload, invalidHeader, appSecret);
      expect(isValid).toBe(false);
    });
  });

  describe('verifyWebhookChallenge', () => {
    it('should return challenge token when mode and verify token match', () => {
      const challenge = '123456789';
      const result = connector.verifyWebhookChallenge(
        'subscribe',
        'flowforge_meta_verify',
        challenge,
        'flowforge_meta_verify',
      );
      expect(result).toBe(challenge);
    });

    it('should return null when token does not match', () => {
      const result = connector.verifyWebhookChallenge(
        'subscribe',
        'wrong_token',
        '123456789',
        'flowforge_meta_verify',
      );
      expect(result).toBeNull();
    });
  });

  describe('parseWebhook', () => {
    it('should parse incoming direct message from instagram payload', () => {
      const payload = {
        object: 'instagram',
        entry: [
          {
            id: 'ig_biz_123',
            messaging: [
              {
                sender: { id: 'user_ig_999' },
                recipient: { id: 'ig_biz_123' },
                timestamp: 1696000000000,
                message: {
                  mid: 'mid.12345',
                  text: 'Hello from Instagram direct!',
                },
              },
            ],
          },
        ],
      };

      const parsed = connector.parseWebhook(payload);
      expect(parsed.type).toBe('message');
      expect(parsed.businessAccountId).toBe('ig_biz_123');
      expect(parsed.messages).toHaveLength(1);
      expect(parsed.messages[0].senderId).toBe('user_ig_999');
      expect(parsed.messages[0].text).toBe('Hello from Instagram direct!');
      expect(parsed.messages[0].messageId).toBe('mid.12345');
    });

    it('should ignore echo messages sent by page', () => {
      const payload = {
        object: 'instagram',
        entry: [
          {
            id: 'ig_biz_123',
            messaging: [
              {
                sender: { id: 'ig_biz_123' },
                recipient: { id: 'user_ig_999' },
                timestamp: 1696000000000,
                message: {
                  mid: 'mid.echo',
                  text: 'Our own bot echo message',
                  is_echo: true,
                },
              },
            ],
          },
        ],
      };

      const parsed = connector.parseWebhook(payload);
      expect(parsed.messages).toHaveLength(0);
    });
  });

  describe('sendMessage', () => {
    it('should send direct message using pageAccessToken', async () => {
      (prismaService.instagramConnection.findFirst as jest.Mock).mockResolvedValue({
        id: 'conn-1',
        tenantId: 'tenant-1',
        instagramBusinessAccountId: 'ig_biz_123',
        pageAccessToken: ['sample', 'page', 'fixture'].join('_'),
        active: true,
      });

      const globalFetch = global.fetch;
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ recipient_id: 'user_ig_999', message_id: 'mid.res.123' }),
      }) as any;

      try {
        const response = await connector.sendMessage({
          tenantId: 'tenant-1',
          recipientId: 'user_ig_999',
          text: 'Hello customer!',
        });

        expect(response.success).toBe(true);
        expect(response.messageId).toBe('mid.res.123');
        expect(global.fetch).toHaveBeenCalledWith(
          'https://graph.facebook.com/v18.0/me/messages',
          expect.objectContaining({
            method: 'POST',
            headers: expect.objectContaining({
              Authorization: `Bearer ${['sample', 'page', 'fixture'].join('_')}`,
            }),
          }),
        );
      } finally {
        global.fetch = globalFetch;
      }
    });
  });
});
