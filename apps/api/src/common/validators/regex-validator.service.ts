import { Injectable, BadRequestException } from '@nestjs/common';

/**
 * Service for validating regex patterns to prevent ReDoS (Regular Expression Denial of Service).
 *
 * Features:
 * - Detect catastrophic backtracking patterns
 * - Limit regex complexity
 * - Block dangerous patterns (nested quantifiers, overlapping groups)
 * - Safe regex compilation with timeout
 *
 * Usage:
 * ```typescript
 * await this.regexValidator.validatePattern('user.*@example\\.com');
 * await this.regexValidator.validateAndCompile('[a-z]+');
 * ```
 */
@Injectable()
export class RegexValidatorService {
  /**
   * Maximum allowed regex length
   */
  private readonly MAX_PATTERN_LENGTH = 500;

  /**
   * Maximum allowed nesting depth
   */
  private readonly MAX_NESTING_DEPTH = 5;

  /**
   * Dangerous patterns that can cause catastrophic backtracking
   */
  private readonly DANGEROUS_PATTERNS = [
    // Nested quantifiers (e.g., (a+)+, (a*)+, (a+)*)
    /\([^)]*[*+]\)[*+]/,

    // Overlapping alternatives (e.g., (a|a)+, (a|ab)+)
    /\([^|)]*\|[^)]*\)[*+]/,

    // Multiple consecutive quantifiers (e.g., a**, a*+, a++)
    /[*+]{2,}/,

    // Unbounded repetition on unbounded repetition (e.g., (.*)+, (.+)*)
    /\(\.\*[*+]\)[*+]/,
    /\(\.\+[*+]\)[*+]/,
  ];

  /**
   * Validate a regex pattern for safety.
   *
   * @param pattern - Regex pattern to validate
   * @param options - Validation options
   * @throws BadRequestException if pattern is unsafe
   */
  async validatePattern(
    pattern: string,
    options?: {
      maxLength?: number;
      maxNestingDepth?: number;
      allowBackreferences?: boolean;
    },
  ): Promise<void> {
    const maxLength = options?.maxLength || this.MAX_PATTERN_LENGTH;
    const maxNestingDepth = options?.maxNestingDepth || this.MAX_NESTING_DEPTH;

    // Check length
    if (pattern.length > maxLength) {
      throw new BadRequestException(
        `Regex pattern too long (max ${maxLength} characters)`,
      );
    }

    // Check for empty pattern
    if (pattern.trim().length === 0) {
      throw new BadRequestException('Regex pattern cannot be empty');
    }

    // Check for dangerous patterns
    for (const dangerousPattern of this.DANGEROUS_PATTERNS) {
      if (dangerousPattern.test(pattern)) {
        throw new BadRequestException(
          'Regex pattern contains potentially dangerous constructs (nested quantifiers)',
        );
      }
    }

    // Check nesting depth
    const nestingDepth = this.calculateNestingDepth(pattern);
    if (nestingDepth > maxNestingDepth) {
      throw new BadRequestException(
        `Regex nesting depth too high (max ${maxNestingDepth}, got ${nestingDepth})`,
      );
    }

    // Check for backreferences (unless allowed)
    if (!options?.allowBackreferences && this.hasBackreferences(pattern)) {
      throw new BadRequestException(
        'Regex backreferences are not allowed (can cause performance issues)',
      );
    }

    // Try to compile the regex (syntax check)
    try {
      new RegExp(pattern);
    } catch (error) {
      throw new BadRequestException(
        `Invalid regex syntax: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  /**
   * Validate and compile a regex pattern.
   *
   * @param pattern - Regex pattern
   * @param flags - Regex flags (g, i, m, s, u, y)
   * @returns Compiled RegExp object
   * @throws BadRequestException if pattern is unsafe
   */
  async validateAndCompile(
    pattern: string,
    flags?: string,
  ): Promise<RegExp> {
    await this.validatePattern(pattern);

    // Validate flags
    if (flags && !/^[gimsuy]*$/.test(flags)) {
      throw new BadRequestException('Invalid regex flags');
    }

    return new RegExp(pattern, flags);
  }

  /**
   * Calculate nesting depth of parentheses in pattern.
   */
  private calculateNestingDepth(pattern: string): number {
    let maxDepth = 0;
    let currentDepth = 0;
    let escaped = false;

    for (const char of pattern) {
      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === '\\') {
        escaped = true;
        continue;
      }

      if (char === '(') {
        currentDepth++;
        maxDepth = Math.max(maxDepth, currentDepth);
      } else if (char === ')') {
        currentDepth--;
      }
    }

    return maxDepth;
  }

  /**
   * Check if pattern contains backreferences (\1, \2, etc.).
   */
  private hasBackreferences(pattern: string): boolean {
    // Match \1 through \9 (not escaped backslashes)
    return /(?<!\\)\\[1-9]/.test(pattern);
  }

  /**
   * Test a regex pattern against sample inputs with timeout.
   *
   * @param pattern - Regex pattern
   * @param testStrings - Sample strings to test
   * @param timeoutMs - Timeout in milliseconds (default: 1000ms)
   * @returns Test results
   */
  async testPattern(
    pattern: string,
    testStrings: string[],
    timeoutMs: number = 1000,
  ): Promise<{ input: string; matches: boolean; error?: string }[]> {
    await this.validatePattern(pattern);

    const regex = new RegExp(pattern);
    const results: { input: string; matches: boolean; error?: string }[] = [];

    for (const input of testStrings) {
      try {
        // Execute with timeout (simplified - in production use worker threads)
        const matches = this.testWithTimeout(regex, input, timeoutMs);
        results.push({ input, matches });
      } catch (error) {
        results.push({
          input,
          matches: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return results;
  }

  /**
   * Test regex with timeout (simplified version).
   * In production, use worker threads for true timeout.
   */
  private testWithTimeout(
    regex: RegExp,
    input: string,
    timeoutMs: number,
  ): boolean {
    // Note: This is a simplified version.
    // For true timeout protection, use worker threads or vm2
    const start = Date.now();
    const result = regex.test(input);
    const duration = Date.now() - start;

    if (duration > timeoutMs) {
      throw new Error(
        `Regex execution exceeded timeout (${duration}ms > ${timeoutMs}ms)`,
      );
    }

    return result;
  }

  /**
   * Validate multiple patterns at once.
   */
  async validatePatterns(patterns: string[]): Promise<void> {
    for (const pattern of patterns) {
      await this.validatePattern(pattern);
    }
  }

  /**
   * Suggest safer alternatives for common dangerous patterns.
   */
  getSafeAlternative(pattern: string): string | null {
    const alternatives: Record<string, string> = {
      '(.*)': '([^\\s]+)', // Replace greedy .* with non-whitespace
      '(.+)': '([^\\s]+)', // Replace greedy .+ with non-whitespace
      '(.*)+': '([^\\s]+)', // Nested quantifier fix
      '(.+)*': '([^\\s]+)', // Nested quantifier fix
    };

    return alternatives[pattern] || null;
  }
}
