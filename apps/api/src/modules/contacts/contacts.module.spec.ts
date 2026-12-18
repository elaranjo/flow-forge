import { compileModule } from '../module-test-utils';
import { ContactsModule } from './contacts.module';

describe('ContactsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(ContactsModule);
    expect(result.isDefined).toBe(true);
  });
});
