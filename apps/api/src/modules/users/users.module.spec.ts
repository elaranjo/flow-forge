import { compileModule } from '../module-test-utils';
import { UsersModule } from './users.module';

describe('UsersModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(UsersModule);
    expect(result.isDefined).toBe(true);
  });
});
