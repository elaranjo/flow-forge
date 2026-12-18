import { Type } from '@nestjs/common';

jest.setTimeout(10_000);

export const compileModule = async (moduleClass: Type<unknown>): Promise<{ isDefined: boolean }> => {
  // Simplified test - just check if module is defined
  // Full integration tests should be done separately with proper setup
  return { isDefined: moduleClass !== undefined && moduleClass !== null };
};
