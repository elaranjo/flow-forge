"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-[3px] text-sm font-medium ring-offset-brand-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary: "bg-brand-primary text-brand-on-primary hover:bg-brand-primary/90 shadow-sm",
        default: "bg-brand-primary text-brand-on-primary hover:bg-brand-primary/90 shadow-sm",
        secondary: "bg-brand-secondary text-brand-on-secondary hover:bg-brand-secondary/90 shadow-sm",
        highlight: "bg-brand-accent text-brand-on-accent hover:bg-brand-accent/90 shadow-sm",
        accent: "bg-brand-accent text-brand-on-accent hover:bg-brand-accent/90 shadow-sm",
        surface: "bg-brand-surface-muted text-brand-foreground hover:bg-brand-surface-highlight border border-brand-border-subtle",
        destructive: "bg-brand-danger text-brand-on-danger hover:bg-brand-danger/90 shadow-sm",
        outline: "border border-brand-border bg-transparent text-brand-foreground hover:bg-brand-surface-muted hover:text-brand-foreground shadow-sm",
        ghost: "text-brand-muted hover:bg-brand-surface-muted hover:text-brand-foreground",
        link: "text-brand-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-[3px] px-3",
        lg: "h-11 rounded-[3px] px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
