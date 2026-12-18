import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { OutlookCalendarConnector } from './outlook-calendar.connector';
import { CalendarProvider } from '../calendar.service';

const mockFetch = jest.fn();
global.fetch = mockFetch as any;

describe('OutlookCalendarConnector', () => {
  let service: OutlookCalendarConnector;
  let prisma: any;

  const connection = {
    id: 'conn_1',
    tenantId: 'tenant_1',
    provider: CalendarProvider.OUTLOOK,
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: new Date(Date.now() + 3600_000), // not expired
  };

  const graphEvent = {
    id: 'evt_1',
    subject: 'Reunião com cliente',
    bodyPreview: 'Fechamento',
    body: { content: 'Cliente: Acme\n\nDetalhes' },
    start: { dateTime: '2024-01-01T10:00:00Z' },
    end: { dateTime: '2024-01-01T11:00:00Z' },
    location: { displayName: 'Escritório' },
    attendees: [{ emailAddress: { address: 'a@b.com' } }],
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutlookCalendarConnector,
        {
          provide: PrismaService,
          useValue: {
            calendarConnection: {
              findFirst: jest.fn(),
              update: jest.fn(),
            },
          } as any,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'OUTLOOK_CLIENT_ID') return 'outlook-client-id';
              if (key === 'OUTLOOK_CLIENT_SECRET') return 'outlook-client-secret';
              return undefined;
            }),
          } as any,
        },
      ],
    }).compile();

    service = module.get<OutlookCalendarConnector>(OutlookCalendarConnector);
    prisma = module.get<PrismaService>(PrismaService) as any;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('refreshAccessToken', () => {
    it('returns a new token and persists it when fetch succeeds', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({
          access_token: 'new-access-token',
          expires_in: 3600,
        }),
      });

      const updated = {
        ...connection,
        accessToken: 'new-access-token',
        expiresAt: new Date(),
      };
      prisma.calendarConnection.update.mockResolvedValue(updated);

      const token = await (service as any).refreshAccessToken(connection);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(prisma.calendarConnection.update).toHaveBeenCalledWith({
        where: { id: connection.id },
        data: expect.objectContaining({ accessToken: 'new-access-token' }),
      });
      expect(token).toBe('new-access-token');
    });

    it('throws UNAUTHORIZED when refresh token is missing', async () => {
      await expect(
        (service as any).refreshAccessToken({ ...connection, refreshToken: null }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    });
  });

  describe('listEvents', () => {
    it('returns mapped events from the Graph API', async () => {
      prisma.calendarConnection.findFirst.mockResolvedValue(connection);
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ value: [graphEvent] }),
      });

      const events = await service.listEvents({
        tenantId: 'tenant_1',
        start: new Date('2024-01-01T00:00:00Z'),
        end: new Date('2024-01-02T00:00:00Z'),
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('calendarView'),
        expect.objectContaining({
          headers: { Authorization: 'Bearer access-token' },
        }),
      );
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        id: 'evt_1',
        title: 'Reunião com cliente',
        location: 'Escritório',
        attendees: ['a@b.com'],
        customerName: 'Acme',
      });
    });

    it('throws BAD_REQUEST for an invalid date range', async () => {
      await expect(
        service.listEvents({
          tenantId: 'tenant_1',
          start: new Date('2024-01-02T00:00:00Z'),
          end: new Date('2024-01-01T00:00:00Z'),
        }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    });

    it('throws NOT_FOUND when no connection exists', async () => {
      prisma.calendarConnection.findFirst.mockResolvedValue(null);

      await expect(
        service.listEvents({
          tenantId: 'tenant_1',
          start: new Date('2024-01-01T00:00:00Z'),
          end: new Date('2024-01-02T00:00:00Z'),
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('throws UNAUTHORIZED when credentials are missing', async () => {
      prisma.calendarConnection.findFirst.mockResolvedValue({
        ...connection,
        refreshToken: null,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(
        service.listEvents({
          tenantId: 'tenant_1',
          start: new Date('2024-01-01T00:00:00Z'),
          end: new Date('2024-01-02T00:00:00Z'),
        }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    });
  });
});
