import { compileModule } from '../module-test-utils';
import { WhatsAppModule } from './whatsapp.module';

describe('WhatsAppModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(WhatsAppModule);
    expect(result.isDefined).toBe(true);
  });
});
