import React from 'react';

interface ShellProps extends React.HTMLAttributes<HTMLDivElement> {
  // Add any specific props for Shell here
}

export function Shell({ className, children, ...props }: ShellProps) {
  return (
    <div className="mx-auto w-full px-4 sm:px-6 lg:px-8" {...props}>
      {children}
    </div>
  );
}