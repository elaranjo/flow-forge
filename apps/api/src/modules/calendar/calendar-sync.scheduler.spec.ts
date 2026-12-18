import { ConfigService } from '@nestjs/config';
import { CalendarSyncService } from './calendar-sync.service';
import { CalendarSyncScheduler } from './calendar-sync.scheduler';

describe('CalendarSyncScheduler retention', () => {
  const deleteMany = jest.fn();
  const syncService = { prisma: { calendarSyncConflict: { deleteMany } } };
  const values = new Map<string, string | number>();
  const configService = { get: jest.fn((key: string) => values.get(key)) };
  let scheduler: CalendarSyncScheduler;

  beforeEach(() => {
    jest.clearAllMocks();
    values.clear();
    scheduler = new CalendarSyncScheduler(
      syncService as unknown as CalendarSyncService,
      configService as unknown as ConfigService,
    );
  });

  it('keeps resolved conflict history when no approved policy is configured', async () => {
    await expect(scheduler.cleanupOldConflicts(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('uses the configured retention period only when version and approval reference exist', async () => {
    values.set('CALENDAR_CONFLICT_RETENTION_DAYS', 45);
    values.set('CALENDAR_CONFLICT_RETENTION_POLICY_VERSION', 'calendar-retention-v1');
    values.set('CALENDAR_CONFLICT_RETENTION_APPROVAL_REFERENCE', 'approval-123');
    deleteMany.mockResolvedValue({ count: 2 });

    await expect(scheduler.cleanupOldConflicts(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(2);

    expect(deleteMany).toHaveBeenCalledWith({
      where: { resolvedAt: { not: null, lt: new Date('2026-09-07T00:00:00.000Z') } },
    });
  });
});
