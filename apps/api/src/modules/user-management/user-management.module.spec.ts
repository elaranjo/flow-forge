import { compileModule } from '../module-test-utils';
import { UserManagementModule } from './user-management.module';

describe('UserManagementModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(UserManagementModule);
    expect(result.isDefined).toBe(true);
  });
});
