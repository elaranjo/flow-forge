import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../components/dialog';

describe('Dialog', () => {
  it('should render trigger', () => {
    render(
      <Dialog>
        <DialogTrigger>Open Dialog</DialogTrigger>
        <DialogContent>
          <p>Dialog content</p>
        </DialogContent>
      </Dialog>,
    );
    const trigger = screen.getByRole('button', { name: /open dialog/i });
    expect(trigger).toBeInTheDocument();
  });

  it('should render dialog content when open', () => {
    render(
      <Dialog open>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <p>Dialog body</p>
        </DialogContent>
      </Dialog>,
    );
    const body = screen.getByText('Dialog body');
    expect(body).toBeInTheDocument();
  });

  it('should render DialogTitle', () => {
    render(
      <Dialog open>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dialog Title</DialogTitle>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );
    const title = screen.getByText('Dialog Title');
    expect(title).toBeInTheDocument();
    expect(title).toHaveClass('text-lg');
    expect(title).toHaveClass('font-semibold');
  });

  it('should render DialogDescription', () => {
    render(
      <Dialog open>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Title</DialogTitle>
            <DialogDescription>Dialog description goes here</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );
    const description = screen.getByText('Dialog description goes here');
    expect(description).toBeInTheDocument();
    expect(description).toHaveClass('text-sm');
    expect(description).toHaveClass('text-brand-muted');
  });

  it('should render DialogHeader with custom className', () => {
    render(
      <Dialog open>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogHeader className="custom-dialog-header">
            <DialogTitle>Header</DialogTitle>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );
    const dialogHeader = screen.getByText('Header').parentElement;
    expect(dialogHeader).toHaveClass('custom-dialog-header');
  });

  it('should render dialog content with default styles', () => {
    render(
      <Dialog open>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent data-testid="content">
          <DialogTitle>Test Title</DialogTitle>
          <p>Body</p>
        </DialogContent>
      </Dialog>,
    );
    const content = screen.getByTestId('content');
    expect(content).toBeInTheDocument();
    expect(content).toHaveClass('fixed');
    expect(content).toHaveClass('z-50');
  });
});
