import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '../components/card';

describe('Card', () => {
  it('should render with default styles', () => {
    render(<Card>Card content</Card>);
    const card = screen.getByText('Card content');
    expect(card).toBeInTheDocument();
    expect(card).toHaveClass('rounded-[3px]');
    expect(card).toHaveClass('border-brand-border');
    expect(card).toHaveClass('shadow-sm');
  });

  it('should accept custom className', () => {
    render(<Card className="custom-card">Card</Card>);
    const card = screen.getByText('Card');
    expect(card).toHaveClass('custom-card');
  });
});

describe('CardHeader', () => {
  it('should render with default styles', () => {
    render(<CardHeader>Header content</CardHeader>);
    const header = screen.getByText('Header content');
    expect(header).toBeInTheDocument();
    expect(header).toHaveClass('flex');
    expect(header).toHaveClass('flex-col');
    expect(header).toHaveClass('p-6');
  });

  it('should accept custom className', () => {
    render(<CardHeader className="custom-header">Header</CardHeader>);
    const header = screen.getByText('Header');
    expect(header).toHaveClass('custom-header');
  });
});

describe('CardTitle', () => {
  it('should render as h3 with default styles', () => {
    render(<CardTitle>Card Title</CardTitle>);
    const title = screen.getByRole('heading', { level: 3, name: /card title/i });
    expect(title).toBeInTheDocument();
    expect(title).toHaveClass('text-lg');
    expect(title).toHaveClass('font-semibold');
    expect(title).toHaveClass('leading-none');
  });

  it('should accept custom className', () => {
    render(<CardTitle className="custom-title">Title</CardTitle>);
    const title = screen.getByRole('heading', { level: 3, name: /title/i });
    expect(title).toHaveClass('custom-title');
  });
});

describe('CardDescription', () => {
  it('should render as p with default styles', () => {
    render(<CardDescription>Description text</CardDescription>);
    const description = screen.getByText('Description text');
    expect(description).toBeInTheDocument();
    expect(description.tagName).toBe('P');
    expect(description).toHaveClass('text-sm');
    expect(description).toHaveClass('text-brand-muted');
  });

  it('should accept custom className', () => {
    render(<CardDescription className="custom-desc">Desc</CardDescription>);
    const description = screen.getByText('Desc');
    expect(description).toHaveClass('custom-desc');
  });
});

describe('CardContent', () => {
  it('should render with default styles', () => {
    render(<CardContent>Content</CardContent>);
    const content = screen.getByText('Content');
    expect(content).toBeInTheDocument();
    expect(content).toHaveClass('p-6');
    expect(content).toHaveClass('pt-0');
  });

  it('should accept custom className', () => {
    render(<CardContent className="custom-content">Content</CardContent>);
    const content = screen.getByText('Content');
    expect(content).toHaveClass('custom-content');
  });
});

describe('CardFooter', () => {
  it('should render with default styles', () => {
    render(<CardFooter>Footer</CardFooter>);
    const footer = screen.getByText('Footer');
    expect(footer).toBeInTheDocument();
    expect(footer).toHaveClass('flex');
    expect(footer).toHaveClass('items-center');
    expect(footer).toHaveClass('p-6');
    expect(footer).toHaveClass('pt-0');
  });

  it('should accept custom className', () => {
    render(<CardFooter className="custom-footer">Footer</CardFooter>);
    const footer = screen.getByText('Footer');
    expect(footer).toHaveClass('custom-footer');
  });
});

describe('Card composition', () => {
  it('should compose full card structure', () => {
    render(
      <Card data-testid="full-card">
        <CardHeader data-testid="card-header">
          <CardTitle>Team Members</CardTitle>
          <CardDescription>Manage your team</CardDescription>
        </CardHeader>
        <CardContent>Content here</CardContent>
        <CardFooter>Footer actions</CardFooter>
      </Card>,
    );

    const title = screen.getByRole('heading', { level: 3, name: /team members/i });
    expect(title).toBeInTheDocument();

    const description = screen.getByText('Manage your team');
    expect(description).toBeInTheDocument();

    const content = screen.getByText('Content here');
    expect(content).toBeInTheDocument();

    const footer = screen.getByText('Footer actions');
    expect(footer).toBeInTheDocument();
  });
});
