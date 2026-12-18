import { compileModule } from '../module-test-utils';
import { LeadsModule } from './leads.module';

describe('LeadsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(LeadsModule);
    expect(result.isDefined).toBe(true);
  });
});
