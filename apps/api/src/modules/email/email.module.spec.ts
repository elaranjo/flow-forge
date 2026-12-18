import { compileModule } from '../module-test-utils';
import { EmailModule } from './email.module';

describe('EmailModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(EmailModule);
    expect(result.isDefined).toBe(true);
  });
});
