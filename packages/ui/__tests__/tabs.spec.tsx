import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// Mock Radix primitives to isolate component class verification
jest.mock('@radix-ui/react-tabs', () => ({
  Root: React.forwardRef(({ children, className, ...props }: any, ref: any) => (
    <div ref={ref} data-testid="tabs-root" className={className} {...props}>{children}</div>
  )),
  List: React.forwardRef(({ children, className, ...props }: any, ref: any) => (
    <div ref={ref} role="tablist" data-testid="tabs-list" className={className} {...props}>{children}</div>
  )),
  Trigger: React.forwardRef(({ children, className, ...props }: any, ref: any) => (
    <button ref={ref} role="tab" data-testid="tabs-trigger" className={className} {...props}>{children}</button>
  )),
  Content: React.forwardRef(({ children, className, ...props }: any, ref: any) => (
    <div ref={ref} role="tabpanel" data-testid="tabs-content" className={className} {...props}>{children}</div>
  )),
}));

import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/tabs';

describe('Tabs Component', () => {
  it('should render tabs structure with 3px/2px design system classes', () => {
    render(
      <Tabs defaultValue="tab1">
        <TabsList>
          <TabsTrigger value="tab1">Tab 1</TabsTrigger>
          <TabsTrigger value="tab2">Tab 2</TabsTrigger>
        </TabsList>
        <TabsContent value="tab1">Content 1</TabsContent>
        <TabsContent value="tab2">Content 2</TabsContent>
      </Tabs>
    );

    const list = screen.getByTestId('tabs-list');
    const triggers = screen.getAllByTestId('tabs-trigger');

    expect(list).toHaveClass('rounded-[3px]');
    expect(list).toHaveClass('bg-brand-surface-muted');
    expect(triggers[0]).toHaveClass('rounded-[2px]');
    expect(triggers[1]).toHaveClass('rounded-[2px]');
    expect(screen.getByText('Content 1')).toBeInTheDocument();
  });

  it('should support custom classNames on TabsList, TabsTrigger, and TabsContent', () => {
    render(
      <Tabs>
        <TabsList className="custom-list">
          <TabsTrigger value="t1" className="custom-trigger">Trigger</TabsTrigger>
        </TabsList>
        <TabsContent value="t1" className="custom-content">Panel</TabsContent>
      </Tabs>
    );

    expect(screen.getByTestId('tabs-list')).toHaveClass('custom-list');
    expect(screen.getByTestId('tabs-trigger')).toHaveClass('custom-trigger');
    expect(screen.getByTestId('tabs-content')).toHaveClass('custom-content');
  });
});
