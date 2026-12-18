import { compileModule } from '../module-test-utils';
import { DashboardModule } from './dashboard.module';

describe('DashboardModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(DashboardModule);
    expect(result.isDefined).toBe(true);
  });
});
