import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Button } from '../components/button';

describe('Button', () => {
  describe('render', () => {
    it('should render with default styles', () => {
      render(<Button>Click me</Button>);
      const button = screen.getByRole('button', { name: /click me/i });
      expect(button).toBeInTheDocument();
      expect(button).toHaveClass('bg-brand-primary');
      expect(button).not.toBeDisabled();
    });

    it('should render with variant prop', () => {
      const variants = ['primary', 'default', 'destructive', 'outline', 'secondary', 'highlight', 'accent', 'surface', 'ghost', 'link'] as const;
      for (const variant of variants) {
        const { unmount } = render(<Button variant={variant}>Variant: {variant}</Button>);
        const button = screen.getByRole('button', { name: new RegExp(variant) });
        expect(button).toBeInTheDocument();
        unmount();
      }
    });

    it('should apply destructive variant styles', () => {
      render(<Button variant="destructive">Delete</Button>);
      const button = screen.getByRole('button', { name: /delete/i });
      expect(button).toHaveClass('bg-brand-danger');
    });

    it('should apply outline variant styles', () => {
      render(<Button variant="outline">Outline</Button>);
      const button = screen.getByRole('button', { name: /outline/i });
      expect(button).toHaveClass('border');
    });

    it('should apply ghost variant styles', () => {
      render(<Button variant="ghost">Ghost</Button>);
      const button = screen.getByRole('button', { name: /ghost/i });
      expect(button).toBeInTheDocument();
    });

    it('should apply link variant styles', () => {
      render(<Button variant="link">Link</Button>);
      const button = screen.getByRole('button', { name: /link/i });
      expect(button).toHaveClass('text-brand-primary');
    });

    it('should render with size prop', () => {
      const sizes = ['default', 'sm', 'lg', 'icon'] as const;
      for (const size of sizes) {
        const { unmount } = render(<Button size={size}>Size: {size}</Button>);
        const button = screen.getByRole('button', { name: new RegExp(size) });
        expect(button).toBeInTheDocument();
        unmount();
      }
    });

    it('should render with sm size styles', () => {
      render(<Button size="sm">Small</Button>);
      const button = screen.getByRole('button', { name: /small/i });
      expect(button).toHaveClass('h-9');
    });

    it('should render with lg size styles', () => {
      render(<Button size="lg">Large</Button>);
      const button = screen.getByRole('button', { name: /large/i });
      expect(button).toHaveClass('h-11');
    });

    it('should render with icon size styles', () => {
      render(<Button size="icon">Icon</Button>);
      const button = screen.getByRole('button', { name: /icon/i });
      expect(button).toHaveClass('h-10');
      expect(button).toHaveClass('w-10');
    });

    it('should render as a link when asChild is true with Slot', () => {
      render(
        <Button asChild data-testid="slot-wrapper">
          <a href="/test">Link Button</a>
        </Button>,
      );
      const link = screen.getByRole('link', { name: /link button/i });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', '/test');
    });

    it('should pass additional className', () => {
      render(<Button className="custom-class">Custom</Button>);
      const button = screen.getByRole('button', { name: /custom/i });
      expect(button).toHaveClass('custom-class');
    });

    it('should call onClick handler', () => {
      const handleClick = jest.fn();
      render(<Button onClick={handleClick}>Click</Button>);
      const button = screen.getByRole('button', { name: /click/i });
      fireEvent.click(button);
      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('should not call onClick when disabled', () => {
      const handleClick = jest.fn();
      render(<Button disabled onClick={handleClick}>Disabled</Button>);
      const button = screen.getByRole('button', { name: /disabled/i });
      fireEvent.click(button);
      expect(handleClick).not.toHaveBeenCalled();
    });

    it('should be disabled when disabled prop is set', () => {
      render(<Button disabled>Disabled</Button>);
      const button = screen.getByRole('button', { name: /disabled/i });
      expect(button).toBeDisabled();
      expect(button).toHaveClass('disabled:pointer-events-none');
    });

    it('should default to primary variant', () => {
      render(<Button>Default</Button>);
      const button = screen.getByRole('button', { name: /default/i });
      expect(button).toHaveClass('bg-brand-primary');
    });

    it('should forward ref', () => {
      const ref = React.createRef<HTMLButtonElement>();
      render(<Button ref={ref}>Ref</Button>);
      expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    });

    it('should render with type="submit" when specified', () => {
      render(<Button type="submit">Submit</Button>);
      const button = screen.getByRole('button', { name: /submit/i });
      expect(button).toHaveAttribute('type', 'submit');
    });
  });
});
