import { compileModule } from '../module-test-utils';
import { NotesModule } from './notes.module';

describe('NotesModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(NotesModule);
    expect(result.isDefined).toBe(true);
  });
});
