import { compileModule } from '../module-test-utils';
import { ActivityModule } from './activity.module';

describe('ActivityModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(ActivityModule);
    expect(result.isDefined).toBe(true);
  });
});
