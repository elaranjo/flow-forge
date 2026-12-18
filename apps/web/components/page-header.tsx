import React from 'react';

interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  // Add any specific props for PageHeader here
}

export function PageHeader({ className, children, ...props }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between px-4 py-4 lg:px-6 lg:py-6" {...props}>
      {children}
    </div>
  );
}

interface PageHeaderHeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  // Add any specific props for PageHeaderHeading here
}

export function PageHeaderHeading({ className, children, ...props }: PageHeaderHeadingProps) {
  return (
    <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100" {...props}>
      {children}
    </h1>
  );
}

interface PageHeaderDescriptionProps extends React.HTMLAttributes<HTMLParagraphElement> {
  // Add any specific props for PageHeaderDescription here
}

export function PageHeaderDescription({ className, children, ...props }: PageHeaderDescriptionProps) {
  return (
    <p className="text-sm text-gray-500 dark:text-gray-400" {...props}>
      {children}
    </p>
  );
}