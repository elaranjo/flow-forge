import { compileModule } from '../module-test-utils';
import { JobsModule } from './jobs.module';

describe('JobsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(JobsModule);
    expect(result.isDefined).toBe(true);
  });
});
