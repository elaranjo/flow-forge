import { compileModule } from '../module-test-utils';
import { NotificationsModule } from './notifications.module';

describe('NotificationsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(NotificationsModule);
    expect(result.isDefined).toBe(true);
  });
});
