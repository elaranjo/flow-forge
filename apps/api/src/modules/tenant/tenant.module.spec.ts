import { compileModule } from '../module-test-utils';
import { TenantModule } from './tenant.module';

describe('TenantModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(TenantModule);
    expect(result.isDefined).toBe(true);
  });
});
