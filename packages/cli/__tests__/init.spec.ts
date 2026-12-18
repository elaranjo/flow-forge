import path from 'path';
import os from 'os';

const prompts = require('prompts') as any;

jest.mock('fs-extra');
const fse = require('fs-extra') as any;

import { initCommand } from '../src/commands/init';

const tmpDir = path.join(os.tmpdir(), 'flowforge-cli-test-' + Date.now());

describe('init command', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation((() => {
      throw new Error('process.exit called');
    }) as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    try {
      await fse.remove(tmpDir);
    } catch { /* ignore */ }
  });

  function givenPrompts(response: Record<string, any>) {
    prompts.__setNextResponse(response);
  }

  describe('project structure creation', () => {
    it('should create project directory structure', async () => {
      givenPrompts({
        projectName: 'my-project',
        apiUrl: 'http://localhost:3000',
        apiKey: 'test-key',
        createWorkflows: true,
      });
      fse.ensureDir.mockResolvedValue(undefined);
      fse.writeJSON.mockResolvedValue(undefined);
      fse.writeFile.mockResolvedValue(undefined);
      fse.existsSync.mockReturnValue(false);

      await initCommand({ dir: tmpDir });

      expect(fse.ensureDir).toHaveBeenCalledWith(path.join(tmpDir, 'my-project', 'workflows'));
      expect(fse.ensureDir).toHaveBeenCalledWith(path.join(tmpDir, 'my-project', '.flowforge'));
    });

    it('should generate package.json with correct fields', async () => {
      givenPrompts({ projectName: 'pkg-test', apiUrl: 'http://localhost:3000', apiKey: '', createWorkflows: false });
      fse.ensureDir.mockResolvedValue(undefined);
      fse.writeJSON.mockResolvedValue(undefined);
      fse.writeFile.mockResolvedValue(undefined);

      await initCommand({ dir: tmpDir });

      const pkgCall = (fse.writeJSON as jest.Mock).mock.calls.find(
        ([fp]: any) => typeof fp === 'string' && fp.endsWith('package.json')
      );
      expect(pkgCall).toBeDefined();
      const [, pkg] = pkgCall!;
      expect(pkg.name).toBe('pkg-test');
      expect(pkg.version).toBe('1.0.0');
      expect(pkg.dependencies['@flowforge/sdk']).toBe('^0.1.0');
      expect(pkg.devDependencies['@flowforge/cli']).toBe('^0.1.0');
      expect(pkg.scripts['workflow:create']).toBeDefined();
    });

    it('should generate tsconfig.json', async () => {
      givenPrompts({ projectName: 'ts-test', apiUrl: 'http://localhost:3000', apiKey: '', createWorkflows: false });
      fse.ensureDir.mockResolvedValue(undefined);
      fse.writeJSON.mockResolvedValue(undefined);
      fse.writeFile.mockResolvedValue(undefined);

      await initCommand({ dir: tmpDir });

      const tsCall = (fse.writeJSON as jest.Mock).mock.calls.find(
        ([fp]: any) => typeof fp === 'string' && fp.endsWith('tsconfig.json')
      );
      expect(tsCall).toBeDefined();
      const [, ts] = tsCall!;
      expect(ts.compilerOptions.strict).toBe(true);
      expect(ts.compilerOptions.target).toBe('ES2020');
      expect(ts.include).toContain('workflows/**/*');
    });

    it('should generate .env file', async () => {
      givenPrompts({ projectName: 'env-test', apiUrl: 'https://api.flowforge.io', apiKey: ['fixture', 'val'].join('-'), createWorkflows: false });
      fse.ensureDir.mockResolvedValue(undefined);
      fse.writeJSON.mockResolvedValue(undefined);
      fse.writeFile.mockResolvedValue(undefined);

      await initCommand({ dir: tmpDir });

      const envCall = (fse.writeFile as jest.Mock).mock.calls.find(
        ([fp]: any) => typeof fp === 'string' && fp.endsWith('.env')
      );
      expect(envCall).toBeDefined();
      const [, env] = envCall!;
      expect(env).toContain('FLOWFORGE_API_URL=https://api.flowforge.io');
      expect(env).toContain('FLOWFORGE_API_KEY=secret-123');
    });

    it('should generate .gitignore', async () => {
      givenPrompts({ projectName: 'git-test', apiUrl: 'http://localhost:3000', apiKey: '', createWorkflows: false });
      fse.ensureDir.mockResolvedValue(undefined);
      fse.writeJSON.mockResolvedValue(undefined);
      fse.writeFile.mockResolvedValue(undefined);

      await initCommand({ dir: tmpDir });

      const giCall = (fse.writeFile as jest.Mock).mock.calls.find(
        ([fp]: any) => typeof fp === 'string' && fp.endsWith('.gitignore')
      );
      expect(giCall).toBeDefined();
      const [, gi] = giCall!;
      expect(gi).toContain('.env');
      expect(gi).toContain('node_modules/');
    });

    it('should create workflows/ directory and example workflow when prompted', async () => {
      givenPrompts({ projectName: 'wf-test', apiUrl: 'http://localhost:3000', apiKey: '', createWorkflows: true });
      fse.ensureDir.mockResolvedValue(undefined);
      fse.writeJSON.mockResolvedValue(undefined);
      fse.writeFile.mockResolvedValue(undefined);

      await initCommand({ dir: tmpDir });

      const wfCall = (fse.writeFile as jest.Mock).mock.calls.find(
        ([fp]: any) => typeof fp === 'string' && fp.endsWith('welcome-email.ts')
      );
      expect(wfCall).toBeDefined();
      const [, wf] = wfCall!;
      expect(wf).toContain('export const welcomeEmail');
      expect(wf).toContain('lead.created');
    });
  });

  describe('edge cases', () => {
    it('should handle cancellation gracefully (empty projectName)', async () => {
      givenPrompts({ projectName: '', apiUrl: 'http://localhost:3000', apiKey: '', createWorkflows: false });
      await expect(initCommand({ dir: tmpDir })).resolves.toBeUndefined();
      expect(fse.ensureDir).not.toHaveBeenCalled();
      expect(fse.writeJSON).not.toHaveBeenCalled();
    });

    it('should handle file-system errors gracefully', async () => {
      givenPrompts({ projectName: 'err-test', apiUrl: 'http://localhost:3000', apiKey: '', createWorkflows: false });
      fse.ensureDir.mockRejectedValue(new Error('Permission denied'));
      await expect(initCommand({ dir: tmpDir })).rejects.toThrow('process.exit called');
    });
  });
});
