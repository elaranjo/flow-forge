import { compileModule } from '../module-test-utils';
import { TelegramModule } from './telegram.module';

describe('TelegramModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(TelegramModule);
    expect(result.isDefined).toBe(true);
  });
});
