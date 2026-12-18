'use client';

import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';

import { cn } from '../lib/utils';

export const Card = forwardRef<ElementRef<'div'>, ComponentPropsWithoutRef<'div'>>(function Card(
  { className, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn('rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground shadow-sm', className)}
      {...props}
    />
  );
});

export const CardHeader = forwardRef<ElementRef<'div'>, ComponentPropsWithoutRef<'div'>>(function CardHeader(
  { className, ...props },
  ref,
) {
  return (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />
  );
});

export const CardTitle = forwardRef<ElementRef<'h3'>, ComponentPropsWithoutRef<'h3'>>(function CardTitle(
  { className, ...props },
  ref,
) {
  return (
    <h3 ref={ref} className={cn('text-lg font-semibold leading-none tracking-tight', className)} {...props} />
  );
});

export const CardDescription = forwardRef<ElementRef<'p'>, ComponentPropsWithoutRef<'p'>>(function CardDescription(
  { className, ...props },
  ref,
) {
  return (
    <p ref={ref} className={cn('text-sm text-brand-muted', className)} {...props} />
  );
});

export const CardContent = forwardRef<ElementRef<'div'>, ComponentPropsWithoutRef<'div'>>(function CardContent(
  { className, ...props },
  ref,
) {
  return <div ref={ref} className={cn('p-6 pt-0', className)} {...props} />;
});

export const CardFooter = forwardRef<ElementRef<'div'>, ComponentPropsWithoutRef<'div'>>(function CardFooter(
  { className, ...props },
  ref,
) {
  return <div ref={ref} className={cn('flex items-center p-6 pt-0', className)} {...props} />;
});
