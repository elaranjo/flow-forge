import { compileModule } from '../module-test-utils';
import { DealsModule } from './deals.module';

describe('DealsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(DealsModule);
    expect(result.isDefined).toBe(true);
  });
});
