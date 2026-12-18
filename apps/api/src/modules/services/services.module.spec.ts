import { compileModule } from '../module-test-utils';
import { ServicesModule } from './services.module';

describe('ServicesModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(ServicesModule);
    expect(result.isDefined).toBe(true);
  });
});
