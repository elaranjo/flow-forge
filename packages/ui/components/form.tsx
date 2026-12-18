'use client';

import * as React from 'react';
import {
  FormProvider,
  Controller,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
  useFormContext,
} from 'react-hook-form';

import { cn } from '../lib/utils';
import { Label } from './label';

const Form = FormProvider;

type FormFieldContextValue<TFieldValues extends FieldValues = FieldValues, TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>> = {
  name: TName;
};

const FormFieldContext = React.createContext<FormFieldContextValue | undefined>(undefined);

export type FormFieldProps<TFieldValues extends FieldValues = FieldValues, TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>> = ControllerProps<TFieldValues, TName>;

export const FormField = <TFieldValues extends FieldValues, TName extends FieldPath<TFieldValues>>({
  ...props
}: FormFieldProps<TFieldValues, TName>) => {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
};

type FormControlChildProps = {
  className?: string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
};

type FormControlProps = {
  children: React.ReactElement<FormControlChildProps>;
  className?: string;
};

const FormItemContext = React.createContext<{ id: string } | undefined>(undefined);

export const FormItem = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(function FormItem(
  { className, ...props },
  ref,
) {
  const id = React.useId();

  return (
    <FormItemContext.Provider value={{ id }}>
      <div ref={ref} className={cn('space-y-2', className)} {...props} />
    </FormItemContext.Provider>
  );
});

export const FormLabel = React.forwardRef<React.ElementRef<typeof Label>, React.ComponentPropsWithoutRef<typeof Label>>(function FormLabel(
  { className, ...props },
  ref,
) {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { formState } = useFormContext();
  const fieldError = fieldContext?.name ? formState.errors[fieldContext.name] : undefined;

  return (
    <Label
      ref={ref}
      className={cn(fieldError ? 'text-brand-danger' : '', className)}
      htmlFor={itemContext?.id}
      {...props}
    />
  );
});

export const FormControl = React.forwardRef<HTMLElement, FormControlProps>(function FormControl(
  { className, ...props },
  ref,
) {
  const itemContext = React.useContext(FormItemContext);
  const fieldContext = React.useContext(FormFieldContext);
  const { formState } = useFormContext();
  const fieldState = fieldContext?.name ? formState.errors[fieldContext.name] : undefined;
  const describedBy = fieldState ? `${itemContext?.id}-message` : itemContext ? `${itemContext.id}-description` : undefined;

  return React.cloneElement(props.children, {
    ref,
    id: itemContext?.id,
    'aria-describedby': describedBy,
    'aria-invalid': !!fieldState,
    className: cn(props.children.props.className, className),
  } as any);
});

export const FormDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(function FormDescription(
  { className, ...props },
  ref,
) {
  const itemContext = React.useContext(FormItemContext);

  return (
    <p
      id={itemContext ? `${itemContext.id}-description` : undefined}
      ref={ref}
      className={cn('text-sm text-brand-muted', className)}
      {...props}
    />
  );
});

export const FormMessage = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(function FormMessage(
  { className, children, ...props },
  ref,
) {
  const itemContext = React.useContext(FormItemContext);
  const fieldContext = React.useContext(FormFieldContext);
  const { formState } = useFormContext();
  const error = fieldContext?.name ? formState.errors[fieldContext.name] : undefined;
  const body = error ? String(error.message ?? children) : children;

  if (!body) {
    return null;
  }

  return (
    <p
      id={itemContext ? `${itemContext.id}-message` : undefined}
      ref={ref}
      className={cn('text-sm font-medium text-brand-danger', className)}
      {...props}
    >
      {body}
    </p>
  );
});

export { Form };
