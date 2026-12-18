/**
 * Prisma Mock Utilities
 *
 * Provides mock instances of PrismaClient for testing.
 * Uses jest-mock-extended for deep mocking.
 */

import { PrismaClient } from '@prisma/client';
import { mockDeep, mockReset, DeepMockProxy } from 'jest-mock-extended';

// Create a deep mock of PrismaClient
export const prismaMock = mockDeep<PrismaClient>();

/**
 * Type-safe Prisma mock instance
 */
export type PrismaMock = DeepMockProxy<PrismaClient>;

/**
 * Reset all mocks before each test
 * Call this in your beforeEach() hooks
 */
export const resetPrismaMock = () => {
  mockReset(prismaMock);
};

/**
 * Mock PrismaService module
 * Import this in your test files:
 *
 * ```typescript
 * import { mockPrismaService } from '@/test/prisma-mock';
 * jest.mock('@/prisma/prisma.service', () => mockPrismaService);
 * ```
 */
export const mockPrismaService = {
  PrismaService: jest.fn().mockImplementation(() => prismaMock),
};
