import { compileModule } from '../module-test-utils';
import { AuthModule } from './auth.module';

describe('AuthModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(AuthModule);
    expect(result.isDefined).toBe(true);
  });
});
