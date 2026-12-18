import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ScriptSandboxService } from './script-sandbox.service';

describe('ScriptSandboxService', () => {
  let sandbox: ScriptSandboxService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ScriptSandboxService],
    }).compile();

    sandbox = module.get<ScriptSandboxService>(ScriptSandboxService);
  });

  describe('Valid Script Execution', () => {
    it('should compute formulas and modify output variables', async () => {
      const code = `
        variables.score = input.leadScore * 2 + 10;
        variables.fullName = input.firstName + " " + input.lastName;
        console.log("Calculated score:", variables.score);
      `;

      const input = { leadScore: 25, firstName: 'Ada', lastName: 'Lovelace' };
      const variables: Record<string, any> = {};

      const result = await sandbox.runScript(code, input, variables);

      expect(result.success).toBe(true);
      expect(result.result).toEqual(
        expect.objectContaining({
          score: 60,
          fullName: 'Ada Lovelace',
        }),
      );
      expect(result.logs).toContain('Calculated score: 60');
    });

    it('should support JSON transformations and date formatting', async () => {
      const code = `
        const data = JSON.parse(input.rawData);
        variables.total = data.items.reduce((acc, item) => acc + item.price, 0);
      `;

      const input = {
        rawData: JSON.stringify({ items: [{ price: 10 }, { price: 20 }, { price: 30 }] }),
      };

      const result = await sandbox.runScript(code, input);
      expect(result.success).toBe(true);
      expect(result.result.total).toBe(60);
    });
  });

  describe('Security Restrictions', () => {
    it('should block access to process keyword', async () => {
      const maliciousCode = `
        const env = process.env;
      `;

      await expect(sandbox.runScript(maliciousCode)).rejects.toThrow(BadRequestException);
    });

    it('should block require keyword', async () => {
      const maliciousCode = `
        const fs = require('fs');
      `;

      await expect(sandbox.runScript(maliciousCode)).rejects.toThrow(BadRequestException);
    });

    it('should block constructor.constructor code injection', async () => {
      const maliciousCode = `
        const func = ({}).constructor.constructor("return process")();
      `;

      await expect(sandbox.runScript(maliciousCode)).rejects.toThrow(BadRequestException);
    });

    it('should block eval execution', async () => {
      const maliciousCode = `
        eval("1 + 1");
      `;

      await expect(sandbox.runScript(maliciousCode)).rejects.toThrow(BadRequestException);
    });
  });

  describe('Resource and Timeout Protection', () => {
    it('should terminate and return error on infinite loop timeout', async () => {
      const infiniteLoopCode = `
        let count = 0;
        while (true) {
          count++;
        }
      `;

      const result = await sandbox.runScript(infiniteLoopCode, {}, {}, { timeoutMs: 100 });
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/timed out/i);
    });
  });
});
