import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { RegexValidatorService } from './regex-validator.service';

describe('RegexValidatorService', () => {
  let service: RegexValidatorService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RegexValidatorService],
    }).compile();

    service = module.get<RegexValidatorService>(RegexValidatorService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Valid Patterns
  // ───────────────────────────────────────────────────────────────────────────

  describe('Valid Patterns', () => {
    it('should allow simple valid patterns', async () => {
      await expect(service.validatePattern('[a-z]+')).resolves.not.toThrow();
      await expect(service.validatePattern('\\d{3}-\\d{4}')).resolves.not.toThrow();
      await expect(service.validatePattern('^[A-Z][a-z]*$')).resolves.not.toThrow();
    });

    it('should allow email validation pattern', async () => {
      const emailPattern = '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$';
      await expect(service.validatePattern(emailPattern)).resolves.not.toThrow();
    });

    it('should allow URL validation pattern', async () => {
      const urlPattern = '^https?://[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(/.*)?$';
      await expect(service.validatePattern(urlPattern)).resolves.not.toThrow();
    });

    it('should allow non-capturing groups without quantifiers', async () => {
      // Note: Alternatives with quantifiers are blocked (even if safe) to prevent ReDoS
      await expect(service.validatePattern('(?:abc)def')).resolves.not.toThrow();
      await expect(service.validatePattern('(?:test)')).resolves.not.toThrow();
    });

    it('should allow lookaheads and lookbehinds', async () => {
      await expect(service.validatePattern('(?=.*[A-Z])(?=.*[a-z])')).resolves.not.toThrow();
      await expect(service.validatePattern('(?<=@)\\w+')).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // ReDoS Protection - Nested Quantifiers
  // ───────────────────────────────────────────────────────────────────────────

  describe('ReDoS Protection - Nested Quantifiers', () => {
    it('should block (a+)+ pattern', async () => {
      await expect(service.validatePattern('(a+)+')).rejects.toThrow(
        'potentially dangerous constructs (nested quantifiers)'
      );
    });

    it('should block (a*)+ pattern', async () => {
      await expect(service.validatePattern('(a*)+')).rejects.toThrow(BadRequestException);
    });

    it('should block (a+)* pattern', async () => {
      await expect(service.validatePattern('(a+)*')).rejects.toThrow(BadRequestException);
    });

    it('should block (.*)+ pattern', async () => {
      await expect(service.validatePattern('(.*)+')).rejects.toThrow(BadRequestException);
    });

    it('should block (.+)* pattern', async () => {
      await expect(service.validatePattern('(.+)*')).rejects.toThrow(BadRequestException);
    });

    it('should block multiple consecutive quantifiers', async () => {
      await expect(service.validatePattern('a**')).rejects.toThrow(BadRequestException);
      await expect(service.validatePattern('a++')).rejects.toThrow(BadRequestException);
      await expect(service.validatePattern('a*+')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // ReDoS Protection - Overlapping Alternatives
  // ───────────────────────────────────────────────────────────────────────────

  describe('ReDoS Protection - Overlapping Alternatives', () => {
    it('should block (a|a)+ pattern', async () => {
      await expect(service.validatePattern('(a|a)+')).rejects.toThrow(
        'potentially dangerous constructs (nested quantifiers)'
      );
    });

    it('should block (a|ab)+ pattern', async () => {
      await expect(service.validatePattern('(a|ab)+')).rejects.toThrow(BadRequestException);
    });

    it('should block (abc|abcd)* pattern', async () => {
      await expect(service.validatePattern('(abc|abcd)*')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Length and Complexity Limits
  // ───────────────────────────────────────────────────────────────────────────

  describe('Length and Complexity Limits', () => {
    it('should reject patterns that are too long', async () => {
      const longPattern = 'a'.repeat(501);
      await expect(service.validatePattern(longPattern)).rejects.toThrow(
        'Regex pattern too long (max 500 characters)'
      );
    });

    it('should allow custom max length', async () => {
      const pattern = 'a'.repeat(100);
      await expect(
        service.validatePattern(pattern, { maxLength: 50 })
      ).rejects.toThrow('Regex pattern too long (max 50 characters)');
    });

    it('should reject empty patterns', async () => {
      await expect(service.validatePattern('')).rejects.toThrow(
        'Regex pattern cannot be empty'
      );
      await expect(service.validatePattern('   ')).rejects.toThrow(
        'Regex pattern cannot be empty'
      );
    });

    it('should reject patterns with excessive nesting', async () => {
      const deepNested = '((((((a))))))'; // Depth 6
      await expect(service.validatePattern(deepNested)).rejects.toThrow(
        'Regex nesting depth too high (max 5, got 6)'
      );
    });

    it('should allow custom max nesting depth', async () => {
      const nested = '(((a)))'; // Depth 3
      await expect(
        service.validatePattern(nested, { maxNestingDepth: 2 })
      ).rejects.toThrow('Regex nesting depth too high (max 2, got 3)');
    });

    it('should correctly calculate nesting depth', async () => {
      // Depth 3: (a(b(c)))
      await expect(service.validatePattern('(a(b(c)))')).resolves.not.toThrow();

      // Depth 1: (a)(b)(c)
      await expect(service.validatePattern('(a)(b)(c)')).resolves.not.toThrow();
    });

    it('should handle escaped parentheses correctly', async () => {
      // Escaped parens should not count toward nesting
      await expect(service.validatePattern('\\(\\)')).resolves.not.toThrow();
      await expect(service.validatePattern('a\\(b\\)c')).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Backreference Protection
  // ───────────────────────────────────────────────────────────────────────────

  describe('Backreference Protection', () => {
    it('should block backreferences by default', async () => {
      await expect(service.validatePattern('(a)\\1')).rejects.toThrow(
        'Regex backreferences are not allowed (can cause performance issues)'
      );
      await expect(service.validatePattern('(\\w+)\\1')).rejects.toThrow(BadRequestException);
      await expect(service.validatePattern('(abc)\\1')).rejects.toThrow(BadRequestException);
    });

    it('should allow backreferences when explicitly enabled', async () => {
      await expect(
        service.validatePattern('(a)\\1', { allowBackreferences: true })
      ).resolves.not.toThrow();
    });

    it('should not block escaped digits', async () => {
      // \\1 in source is a literal backslash + 1
      await expect(service.validatePattern('\\\\1')).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Regex Compilation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Regex Compilation', () => {
    it('should reject invalid regex syntax', async () => {
      await expect(service.validatePattern('[')).rejects.toThrow('Invalid regex syntax');
      await expect(service.validatePattern('(abc')).rejects.toThrow('Invalid regex syntax');
      await expect(service.validatePattern('*')).rejects.toThrow('Invalid regex syntax');
      await expect(service.validatePattern('(?')).rejects.toThrow('Invalid regex syntax');
    });

    it('should compile valid patterns', async () => {
      const regex = await service.validateAndCompile('[a-z]+');
      expect(regex).toBeInstanceOf(RegExp);
      expect(regex.test('hello')).toBe(true);
      expect(regex.test('123')).toBe(false);
    });

    it('should compile with flags', async () => {
      const regex = await service.validateAndCompile('hello', 'i');
      expect(regex.test('HELLO')).toBe(true);
      expect(regex.test('hello')).toBe(true);
    });

    it('should reject invalid flags', async () => {
      await expect(
        service.validateAndCompile('[a-z]+', 'xyz')
      ).rejects.toThrow('Invalid regex flags');
    });

    it('should allow valid flags', async () => {
      await expect(service.validateAndCompile('[a-z]+', 'gi')).resolves.toBeInstanceOf(RegExp);
      await expect(service.validateAndCompile('[a-z]+', 'imsuy')).resolves.toBeInstanceOf(RegExp);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Pattern Testing with Timeout
  // ───────────────────────────────────────────────────────────────────────────

  describe('Pattern Testing with Timeout', () => {
    it('should test pattern against sample inputs', async () => {
      const results = await service.testPattern(
        '^\\d{3}-\\d{4}$',
        ['123-4567', 'abc-defg', '123-456']
      );

      expect(results).toHaveLength(3);
      expect(results[0]).toEqual({ input: '123-4567', matches: true });
      expect(results[1]).toEqual({ input: 'abc-defg', matches: false });
      expect(results[2]).toEqual({ input: '123-456', matches: false });
    });

    it('should handle empty test strings', async () => {
      const results = await service.testPattern('[a-z]+', []);
      expect(results).toHaveLength(0);
    });

    it('should test email pattern', async () => {
      const emailPattern = '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$';
      const results = await service.testPattern(emailPattern, [
        'test@example.com',
        'invalid@',
        'user@domain.co.uk'
      ]);

      expect(results[0].matches).toBe(true);
      expect(results[1].matches).toBe(false);
      expect(results[2].matches).toBe(true);
    });

    it('should respect custom timeout', async () => {
      // This test just ensures the timeout parameter is accepted
      const results = await service.testPattern('[a-z]+', ['hello'], 500);
      expect(results[0].matches).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Batch Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Batch Validation', () => {
    it('should validate multiple patterns', async () => {
      const patterns = [
        '[a-z]+',
        '\\d{3}',
        '^[A-Z]'
      ];

      await expect(service.validatePatterns(patterns)).resolves.not.toThrow();
    });

    it('should fail if any pattern is invalid', async () => {
      const patterns = [
        '[a-z]+',
        '(a+)+', // Dangerous pattern
        '^[A-Z]'
      ];

      await expect(service.validatePatterns(patterns)).rejects.toThrow(BadRequestException);
    });

    it('should fail on first invalid pattern', async () => {
      const patterns = [
        '[a-z]+',
        '[',  // Invalid syntax
        '(a+)+' // This won't be reached
      ];

      await expect(service.validatePatterns(patterns)).rejects.toThrow('Invalid regex syntax');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Safe Alternatives
  // ───────────────────────────────────────────────────────────────────────────

  describe('Safe Alternatives', () => {
    it('should suggest safer alternatives for dangerous patterns', () => {
      expect(service.getSafeAlternative('(.*)')).toBe('([^\\s]+)');
      expect(service.getSafeAlternative('(.+)')).toBe('([^\\s]+)');
      expect(service.getSafeAlternative('(.*)+')).toBe('([^\\s]+)');
      expect(service.getSafeAlternative('(.+)*')).toBe('([^\\s]+)');
    });

    it('should return null for unknown patterns', () => {
      expect(service.getSafeAlternative('[a-z]+')).toBeNull();
      expect(service.getSafeAlternative('unknown')).toBeNull();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('should handle unicode patterns', async () => {
      await expect(service.validatePattern('[\\u0041-\\u005A]')).resolves.not.toThrow();
      await expect(service.validatePattern('\\p{L}+')).resolves.not.toThrow();
    });

    it('should handle character classes', async () => {
      await expect(service.validatePattern('[a-zA-Z0-9_]+')).resolves.not.toThrow();
      await expect(service.validatePattern('[^a-z]')).resolves.not.toThrow();
      await expect(service.validatePattern('[\\w\\s]+')).resolves.not.toThrow();
    });

    it('should handle word boundaries', async () => {
      await expect(service.validatePattern('\\bword\\b')).resolves.not.toThrow();
      await expect(service.validatePattern('\\Bnon-boundary\\B')).resolves.not.toThrow();
    });

    it('should handle anchors', async () => {
      await expect(service.validatePattern('^start')).resolves.not.toThrow();
      await expect(service.validatePattern('end$')).resolves.not.toThrow();
      await expect(service.validatePattern('^exact$')).resolves.not.toThrow();
    });

    it('should handle escaped special characters', async () => {
      await expect(service.validatePattern('\\.')).resolves.not.toThrow();
      await expect(service.validatePattern('\\*')).resolves.not.toThrow();
      await expect(service.validatePattern('\\+')).resolves.not.toThrow();
      await expect(service.validatePattern('\\?')).resolves.not.toThrow();
      await expect(service.validatePattern('\\[')).resolves.not.toThrow();
      await expect(service.validatePattern('\\]')).resolves.not.toThrow();
    });

    it('should handle complex real-world patterns', async () => {
      // Phone number
      const phonePattern = '^\\+?[1-9]\\d{1,14}$';
      await expect(service.validatePattern(phonePattern)).resolves.not.toThrow();

      // Credit card (simplified)
      const ccPattern = '^\\d{4}[- ]?\\d{4}[- ]?\\d{4}[- ]?\\d{4}$';
      await expect(service.validatePattern(ccPattern)).resolves.not.toThrow();

      // IP address
      const ipPattern = '^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$';
      await expect(service.validatePattern(ipPattern)).resolves.not.toThrow();
    });

    it('should handle patterns with repetition ranges', async () => {
      await expect(service.validatePattern('a{3}')).resolves.not.toThrow();
      await expect(service.validatePattern('a{3,5}')).resolves.not.toThrow();
      await expect(service.validatePattern('a{3,}')).resolves.not.toThrow();
    });

    it('should handle optional groups', async () => {
      await expect(service.validatePattern('(abc)?')).resolves.not.toThrow();
      await expect(service.validatePattern('a?b?c?')).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Security Best Practices
  // ───────────────────────────────────────────────────────────────────────────

  describe('Security Best Practices', () => {
    it('should block known ReDoS attack patterns', async () => {
      // Classic ReDoS patterns from security research
      const reDoSPatterns = [
        '(a+)+',
        '(a|a)*',
        '(a*)*',
        '(.*)*',
        '(.+)+',
        '(a+)+b',
        '([a-zA-Z]+)*',
      ];

      for (const pattern of reDoSPatterns) {
        await expect(service.validatePattern(pattern)).rejects.toThrow(BadRequestException);
      }
    });

    it('should allow safe alternatives to greedy patterns', async () => {
      // These are safer patterns that avoid catastrophic backtracking
      const safePatterns = [
        '[a-z]+',
        '[^\\s]+',
        '\\w+',
        '[a-zA-Z0-9]+',
        '.{1,100}',
      ];

      for (const pattern of safePatterns) {
        await expect(service.validatePattern(pattern)).resolves.not.toThrow();
      }
    });
  });
});
