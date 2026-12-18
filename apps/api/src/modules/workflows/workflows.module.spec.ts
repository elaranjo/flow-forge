import { compileModule } from '../module-test-utils';
import { WorkflowsModule } from './workflows.module';

describe('WorkflowsModule', () => {
  it('should be defined', async () => {
    const result = await compileModule(WorkflowsModule);
    expect(result.isDefined).toBe(true);
  });
});
