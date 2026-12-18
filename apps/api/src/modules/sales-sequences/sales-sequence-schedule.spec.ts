import { getNextBusinessOpening } from './sales-sequence-schedule';

describe('getNextBusinessOpening', () => {
  it('uses the configured tenant schedule and timezone', () => {
    const schedule = [{ dayOfWeek: 1, active: true, intervals: [{ start: '10:00', end: '16:00' }] }];
    const now = new Date('2026-10-19T12:00:00.000Z'); // Monday, 09:00 in Sao Paulo

    expect(getNextBusinessOpening(now, 'America/Sao_Paulo', schedule)).toEqual({
      isOpen: false,
      nextOpening: new Date('2026-10-19T13:00:00.000Z'),
    });
  });

  it('uses the existing weekday 09:00-18:00 default when a tenant has no custom hours', () => {
    const now = new Date('2026-10-23T22:00:00.000Z'); // Friday, 19:00 in Sao Paulo

    expect(getNextBusinessOpening(now, 'America/Sao_Paulo', null)).toEqual({
      isOpen: false,
      nextOpening: new Date('2026-10-26T12:00:00.000Z'),
    });
  });

  it('recognizes an active interval and returns the next opening of that interval', () => {
    const schedule = [{ dayOfWeek: 1, active: true, intervals: [{ start: '09:00', end: '18:00' }] }];
    const now = new Date('2026-10-19T15:00:00.000Z');

    expect(getNextBusinessOpening(now, 'America/Sao_Paulo', schedule)).toEqual({
      isOpen: true,
      nextOpening: new Date('2026-10-19T12:00:00.000Z'),
    });
  });
});
