/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  maxWorkers: 2,
  workerIdleMemoryLimit: '512MB',
  testMatch: ['**/__tests__/**/*.spec.ts', '**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }],
  },
  moduleNameMapper: {
    '^chalk$': '<rootDir>/__mocks__/chalk.js',
    '^ora$': '<rootDir>/__mocks__/ora.js',
    '^prompts$': '<rootDir>/__mocks__/prompts.js',
    '^axios$': '<rootDir>/__mocks__/axios.js',
    '^dotenv$': '<rootDir>/__mocks__/dotenv.js',
  },
};
