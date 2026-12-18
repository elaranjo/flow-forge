import { compileModule } from '../module-test-utils';
import { TwilioWhatsAppModule } from './twilio-whatsapp.module';

describe('TwilioWhatsAppModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(TwilioWhatsAppModule);
    expect(result.isDefined).toBe(true);
  });
});
