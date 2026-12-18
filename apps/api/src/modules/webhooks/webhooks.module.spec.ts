import { compileModule } from '../module-test-utils';
import { WebhooksModule } from './webhooks.module';

describe('WebhooksModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(WebhooksModule);
    expect(result.isDefined).toBe(true);
  });
});
