import { compileModule } from '../module-test-utils';
import { MessageSyncModule } from './message-sync.module';

describe('MessageSyncModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(MessageSyncModule);
    expect(result.isDefined).toBe(true);
  });
});
