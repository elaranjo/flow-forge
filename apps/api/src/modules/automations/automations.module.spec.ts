import { compileModule } from '../module-test-utils';
import { AutomationsModule } from './automations.module';

describe('AutomationsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(AutomationsModule);
    expect(result.isDefined).toBe(true);
  });
});
