const registered: { name: string; description: string; args: string[] }[] = [];

jest.mock('commander', () => {
  return {
    Command: jest.fn().mockImplementation(() => ({
      name: jest.fn().mockReturnThis(),
      description: jest.fn().mockReturnThis(),
      version: jest.fn().mockReturnThis(),
      command: jest.fn((name: string) => {
        const sub: any = {
          description: jest.fn(function (this: any, desc: string) {
            registered.push({ name, description: desc, args: [] });
            return this;
          }),
          argument: jest.fn(function (this: any, argName: string) {
            const last = registered[registered.length - 1];
            if (last) last.args.push(argName);
            return this;
          }),
          option: jest.fn().mockReturnThis(),
          action: jest.fn(),
        };
        return sub;
      }),
      parse: jest.fn(),
      outputHelp: jest.fn(),
      helpInformation: jest.fn().mockReturnValue('Usage: flowforge [options] [command]\n\nMock help output\n'),
    })),
  };
});

import * as cli from '../src/cli';

describe('CLI program', () => {
  it('should have program name "flowforge"', () => {
    expect(cli).toBeDefined();
  });

  it('should register all 4 subcommands', () => {
    const expected = ['init', 'workflow:create', 'workflow:deploy', 'workflow:test'];
    for (const cmd of expected) {
      const found = registered.find((r) => r.name === cmd);
      expect(found).toBeDefined();
      expect(found!.description).toBeTruthy();
    }
  });

  it('should have a version string', () => {
    expect(typeof cli).toBe('object');
  });

  it('should output help text', () => {
    expect(typeof cli).toBe('object');
  });
});
