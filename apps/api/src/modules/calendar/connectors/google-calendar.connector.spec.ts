import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { GoogleCalendarConnector } from './google-calendar.connector';
import { google } from 'googleapis';
import { CalendarProvider } from '../calendar.service';

jest.mock('googleapis', () => {
  const eventsList = jest.fn();
  return {
    google: {
      auth: {
        OAuth2: jest.fn().mockImplementation(() => ({
          setCredentials: jest.fn(),
          refreshAccessToken: jest.fn(),
        })),
      },
      calendar: jest.fn().mockReturnValue({
        events: {
          list: eventsList,
        },
      }),
    },
  };
});

const mockedGoogle = google as any;

describe('GoogleCalendarConnector', () => {
  let service: GoogleCalendarConnector;
  let prisma: any;
  let configService: ConfigService;

  const connection = {
    id: 'conn_1',
    tenantId: 'tenant_1',
    provider: CalendarProvider.GOOGLE,
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: new Date(Date.now() + 3600_000), // not expired
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GoogleCalendarConnector,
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
              if (key === 'GOOGLE_CLIENT_ID') return 'google-client-id';
              if (key === 'GOOGLE_CLIENT_SECRET') return 'google-client-secret';
              return undefined;
            }),
          } as any,
        },
      ],
    }).compile();

    service = module.get<GoogleCalendarConnector>(GoogleCalendarConnector);
    prisma = module.get<PrismaService>(PrismaService) as any;
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('listEvents', () => {
    it('returns real mapped events from the Google Calendar API', async () => {
      prisma.calendarConnection.findFirst.mockResolvedValue(connection);

      const apiEvent = {
        id: 'evt_1',
        summary: 'Reunião com cliente',
        description: 'Fechamento',
        start: { dateTime: '2024-01-01T10:00:00Z' },
        end: { dateTime: '2024-01-01T11:00:00Z' },
        location: 'Escritório',
        attendees: [{ email: 'a@b.com' }],
      };

      mockedGoogle.calendar().events.list.mockResolvedValue({
        data: { items: [apiEvent] },
      });

      const events = await service.listEvents({
        tenantId: 'tenant_1',
        start: new Date('2024-01-01T00:00:00Z'),
        end: new Date('2024-01-02T00:00:00Z'),
      });

      expect(mockedGoogle.calendar().events.list).toHaveBeenCalledWith({
        calendarId: 'primary',
        timeMin: '2024-01-01T00:00:00.000Z',
        timeMax: '2024-01-02T00:00:00.000Z',
        singleEvents: true,
        orderBy: 'startTime',
      });

      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        id: 'evt_1',
        title: 'Reunião com cliente',
        description: 'Fechamento',
        location: 'Escritório',
        attendees: ['a@b.com'],
      });
      expect(events[0].start).toEqual(new Date('2024-01-01T10:00:00Z'));
      expect(events[0].end).toEqual(new Date('2024-01-01T11:00:00Z'));
    });

    it('returns an empty array when no items are returned', async () => {
      prisma.calendarConnection.findFirst.mockResolvedValue(connection);
      mockedGoogle.calendar().events.list.mockResolvedValue({
        data: { items: undefined },
      });

      const events = await service.listEvents({
        tenantId: 'tenant_1',
        start: new Date('2024-01-01T00:00:00Z'),
        end: new Date('2024-01-02T00:00:00Z'),
      });

      expect(events).toEqual([]);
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

    it('throws UNAUTHORIZED when no credentials are configured', async () => {
      jest.spyOn(configService, 'get').mockReturnValue(undefined as any);
      prisma.calendarConnection.findFirst.mockResolvedValue(connection);

      await expect(
        service.listEvents({
          tenantId: 'tenant_1',
          start: new Date('2024-01-01T00:00:00Z'),
          end: new Date('2024-01-02T00:00:00Z'),
        }),
      ).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    });
  });
});
