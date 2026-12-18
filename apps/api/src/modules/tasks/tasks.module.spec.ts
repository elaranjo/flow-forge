import { compileModule } from '../module-test-utils';
import { TasksModule } from './tasks.module';

describe('TasksModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(TasksModule);
    expect(result.isDefined).toBe(true);
  });
});
