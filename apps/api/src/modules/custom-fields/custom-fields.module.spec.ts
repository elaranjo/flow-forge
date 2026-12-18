import { compileModule } from '../module-test-utils';
import { CustomFieldsModule } from './custom-fields.module';

describe('CustomFieldsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(CustomFieldsModule);
    expect(result.isDefined).toBe(true);
  });
});
