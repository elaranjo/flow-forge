import { compileModule } from '../module-test-utils';
import { PipelinesModule } from './pipelines.module';

describe('PipelinesModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(PipelinesModule);
    expect(result.isDefined).toBe(true);
  });
});
