import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../components/table';

describe('Table', () => {
  it('should render with default styles', () => {
    render(<Table />);
    const table = screen.getByRole('table');
    expect(table).toBeInTheDocument();
    expect(table).toHaveClass('w-full');
    expect(table).toHaveClass('caption-bottom');
  });

  it('should apply custom className', () => {
    render(<Table className="custom-table" />);
    const table = screen.getByRole('table');
    expect(table).toHaveClass('custom-table');
  });
});

describe('TableHeader', () => {
  it('should render with default styles', () => {
    render(
      <Table>
        <TableHeader />
      </Table>,
    );
    const header = screen.getByRole('rowgroup');
    expect(header).toBeInTheDocument();
    expect(header.tagName).toBe('THEAD');
    expect(header).toHaveClass('border-b');
  });
});

describe('TableBody', () => {
  it('should render with default styles', () => {
    render(
      <Table>
        <TableBody data-testid="body" />
      </Table>,
    );
    const body = screen.getByTestId('body');
    expect(body).toBeInTheDocument();
    expect(body.tagName).toBe('TBODY');
  });
});

describe('TableRow', () => {
  it('should render rows', () => {
    render(
      <Table>
        <TableBody>
          <TableRow data-testid="row" />
        </TableBody>
      </Table>,
    );
    const row = screen.getByTestId('row');
    expect(row).toBeInTheDocument();
    expect(row.tagName).toBe('TR');
    expect(row).toHaveClass('border-b');
  });

  it('should apply custom className', () => {
    render(
      <Table>
        <TableBody>
          <TableRow className="custom-row" />
        </TableBody>
      </Table>,
    );
    const row = document.querySelector('.custom-row');
    expect(row).toBeInTheDocument();
  });
});

describe('TableHead', () => {
  it('should render with default styles', () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    const head = screen.getByText('Name');
    expect(head).toBeInTheDocument();
    expect(head.tagName).toBe('TH');
    expect(head).toHaveClass('h-12');
    expect(head).toHaveClass('text-brand-muted');
  });
});

describe('TableCell', () => {
  it('should render cells', () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>Cell data</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const cell = screen.getByText('Cell data');
    expect(cell).toBeInTheDocument();
    expect(cell.tagName).toBe('TD');
    expect(cell).toHaveClass('p-4');
  });
});

describe('Table composition', () => {
  it('should compose with header and body', () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>John</TableCell>
            <TableCell>john@example.com</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>Jane</TableCell>
            <TableCell>jane@example.com</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('John')).toBeInTheDocument();
    expect(screen.getByText('john@example.com')).toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(3);
  });
});
