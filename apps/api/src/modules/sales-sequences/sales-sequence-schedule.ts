export interface BusinessHourInterval {
  start: string;
  end: string;
}

export interface BusinessHourDay {
  dayOfWeek: number;
  active?: boolean;
  intervals: BusinessHourInterval[];
}

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
}

const weekdayIndex: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const defaultHours: BusinessHourDay[] = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  active: true,
  intervals: [{ start: '09:00', end: '18:00' }],
}));

function localParts(date: Date, timezone: string): LocalParts {
  const values = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    weekday: weekdayIndex[values.weekday] ?? 0,
  };
}

function minutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
}

function intervalsFor(schedule: BusinessHourDay[], dayOfWeek: number): Array<{ start: number; end: number }> {
  const day = schedule.find((item) => item.dayOfWeek === dayOfWeek);
  if (!day || day.active === false || !Array.isArray(day.intervals)) return [];
  return day.intervals.flatMap((interval) => {
    const start = minutes(interval.start);
    const end = minutes(interval.end);
    return start !== null && end !== null && end > start ? [{ start, end }] : [];
  }).sort((a, b) => a.start - b.start);
}

function localTimeToDate(parts: Pick<LocalParts, 'year' | 'month' | 'day'>, minuteOfDay: number, timezone: string): Date {
  const targetHour = Math.floor(minuteOfDay / 60);
  const targetMinute = minuteOfDay % 60;
  const targetAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, targetHour, targetMinute);
  let guess = targetAsUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const observed = localParts(new Date(guess), timezone);
    const observedAsUtc = Date.UTC(observed.year, observed.month - 1, observed.day, observed.hour, observed.minute);
    const correction = targetAsUtc - observedAsUtc;
    if (correction === 0) break;
    guess += correction;
  }
  return new Date(guess);
}

export function getNextBusinessOpening(
  now: Date,
  timezone: string,
  configuredSchedule: unknown,
): { isOpen: boolean; nextOpening: Date } {
  const schedule = Array.isArray(configuredSchedule) ? configuredSchedule as BusinessHourDay[] : defaultHours;
  const current = localParts(now, timezone);
  const currentMinute = current.hour * 60 + current.minute;
  const todayIntervals = intervalsFor(schedule, current.weekday);
  if (todayIntervals.some(({ start, end }) => currentMinute >= start && currentMinute < end)) {
    const currentInterval = todayIntervals.find(({ start, end }) => currentMinute >= start && currentMinute < end)!;
    return { isOpen: true, nextOpening: localTimeToDate(current, currentInterval.start, timezone) };
  }
  const laterToday = todayIntervals.find(({ start }) => start > currentMinute);
  if (laterToday) return { isOpen: false, nextOpening: localTimeToDate(current, laterToday.start, timezone) };

  for (let offset = 1; offset <= 7; offset += 1) {
    const dayDate = new Date(Date.UTC(current.year, current.month - 1, current.day + offset));
    const day: Pick<LocalParts, 'year' | 'month' | 'day'> = {
      year: dayDate.getUTCFullYear(),
      month: dayDate.getUTCMonth() + 1,
      day: dayDate.getUTCDate(),
    };
    const dayOfWeek = dayDate.getUTCDay();
    const firstInterval = intervalsFor(schedule, dayOfWeek)[0];
    if (firstInterval) return { isOpen: false, nextOpening: localTimeToDate(day, firstInterval.start, timezone) };
  }
  return { isOpen: false, nextOpening: new Date(now.getTime() + 24 * 60 * 60_000) };
}
