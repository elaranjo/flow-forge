import { compileModule } from '../module-test-utils';
import { AnalyticsModule } from './analytics.module';

describe('AnalyticsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(AnalyticsModule);
    expect(result.isDefined).toBe(true);
  });
});
