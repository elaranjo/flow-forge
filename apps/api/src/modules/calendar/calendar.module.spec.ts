import { compileModule } from '../module-test-utils';
import { CalendarModule } from './calendar.module';

describe('CalendarModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(CalendarModule);
    expect(result.isDefined).toBe(true);
  });
});
