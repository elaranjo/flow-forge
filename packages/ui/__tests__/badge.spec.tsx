import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Badge } from '../components/badge';

describe('Badge', () => {
  it('should render with default variant', () => {
    render(<Badge>Default</Badge>);
    const badge = screen.getByText('Default');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-brand-primary');
    expect(badge).toHaveClass('text-brand-on-primary');
  });

  it('should render secondary variant', () => {
    render(<Badge variant="secondary">Secondary</Badge>);
    const badge = screen.getByText('Secondary');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-brand-surface-muted');
    expect(badge).toHaveClass('text-brand-foreground');
  });

  it('should render success variant', () => {
    render(<Badge variant="success">Success</Badge>);
    const badge = screen.getByText('Success');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-brand-success-surface');
    expect(badge).toHaveClass('text-brand-success-foreground');
  });

  it('should render destructive variant', () => {
    render(<Badge variant="destructive">Destructive</Badge>);
    const badge = screen.getByText('Destructive');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-brand-danger-surface');
    expect(badge).toHaveClass('text-brand-danger-foreground');
  });

  it('should render outline variant', () => {
    render(<Badge variant="outline">Outline</Badge>);
    const badge = screen.getByText('Outline');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('text-brand-foreground');
  });

  it('should render indigo variant', () => {
    render(<Badge variant="indigo">Indigo</Badge>);
    const badge = screen.getByText('Indigo');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('text-brand-secondary');
  });

  it('should render magenta variant', () => {
    render(<Badge variant="magenta">Magenta</Badge>);
    const badge = screen.getByText('Magenta');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('text-brand-accent-foreground');
  });

  it('should render cyan variant', () => {
    render(<Badge variant="cyan">Cyan</Badge>);
    const badge = screen.getByText('Cyan');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('text-brand-primary');
  });

  it('should render children', () => {
    render(<Badge>Active</Badge>);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('should accept custom className', () => {
    render(<Badge className="custom-badge">Custom</Badge>);
    const badge = screen.getByText('Custom');
    expect(badge).toHaveClass('custom-badge');
  });

  it('should always have base badge classes', () => {
    render(<Badge>Base</Badge>);
    const badge = screen.getByText('Base');
    expect(badge).toHaveClass('inline-flex');
    expect(badge).toHaveClass('rounded-[2px]');
    expect(badge).toHaveClass('font-mono');
    expect(badge).toHaveClass('text-[11px]');
  });

  it('should forward ref', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(<Badge ref={ref}>Ref</Badge>);
    expect(ref.current).toBeInstanceOf(HTMLDivElement);
  });
});
