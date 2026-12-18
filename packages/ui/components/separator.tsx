'use client';

import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';

import { cn } from '../lib/utils';

type SeparatorProps = ComponentPropsWithoutRef<'div'> & {
  orientation?: 'horizontal' | 'vertical';
  decorative?: boolean;
};

export const Separator = forwardRef<ElementRef<'div'>, SeparatorProps>(function Separator(
  { className, orientation = 'horizontal', decorative = true, ...props },
  ref,
) {
  const baseClasses = 'shrink-0 bg-brand-border';
  const orientationClasses =
    orientation === 'vertical' ? 'h-full w-[1px]' : 'h-[1px] w-full';

  return (
    <div
      ref={ref}
      role={decorative ? 'none' : 'separator'}
      aria-orientation={orientation}
      className={cn(baseClasses, orientationClasses, className)}
      {...props}
    />
  );
});
