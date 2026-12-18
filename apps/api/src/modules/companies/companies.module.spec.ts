import { compileModule } from '../module-test-utils';
import { CompaniesModule } from './companies.module';

describe('CompaniesModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(CompaniesModule);
    expect(result.isDefined).toBe(true);
  });
});
