import { compileModule } from '../module-test-utils';
import { TagsModule } from './tags.module';

describe('TagsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(TagsModule);
    expect(result.isDefined).toBe(true);
  });
});
