import '@testing-library/jest-dom';
import { cn } from '../lib/utils';

describe('cn', () => {
  it('should merge class names', () => {
    const result = cn('flex', 'items-center');
    expect(result).toContain('flex');
    expect(result).toContain('items-center');
  });

  it('should handle conditional classes', () => {
    const isActive = true;
    const result = cn('base', isActive && 'active');
    expect(result).toContain('base');
    expect(result).toContain('active');
  });

  it('should handle undefined/null values', () => {
    const result = cn('base', undefined, null, false, 'extra');
    expect(result).toContain('base');
    expect(result).toContain('extra');
    expect(result).not.toContain('null');
    expect(result).not.toContain('undefined');
    expect(result).not.toContain('false');
  });

  it('should merge tailwind classes correctly (tailwind-merge behavior)', () => {
    const result = cn('px-4', 'px-6');
    expect(result).toContain('px-6');
    expect(result).not.toContain('px-4');
  });

  it('should handle conflicting tailwind classes with tailwind-merge', () => {
    const result = cn('text-red-500', 'text-blue-500');
    expect(result).toContain('text-blue-500');
    expect(result).not.toContain('text-red-500');
  });

  it('should return empty string for no inputs', () => {
    const result = cn();
    expect(result).toBe('');
  });

  it('should handle objects with booleans (clsx behavior)', () => {
    const result = cn({ 'flex': true, 'hidden': false });
    expect(result).toContain('flex');
    expect(result).not.toContain('hidden');
  });

  it('should handle nested arrays', () => {
    const result = cn(['flex', ['items-center', 'justify-between']]);
    expect(result).toContain('flex');
    expect(result).toContain('items-center');
    expect(result).toContain('justify-between');
  });
});
