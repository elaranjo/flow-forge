"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../lib/utils"

const TabsListContext = React.createContext<{ variant: "segmented" | "line" }>({
  variant: "segmented",
})

const Tabs = TabsPrimitive.Root

const tabsListVariants = cva(
  "inline-flex items-center text-brand-muted",
  {
    variants: {
      variant: {
        segmented:
          "h-9 rounded-[3px] bg-brand-surface-muted p-1 border border-brand-border-subtle gap-1",
        line:
          "w-full justify-start border-b border-brand-border bg-transparent p-0 gap-6 h-auto rounded-none",
      },
    },
    defaultVariants: {
      variant: "segmented",
    },
  }
)

export interface TabsListProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>,
    VariantProps<typeof tabsListVariants> {}

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  TabsListProps
>(({ className, variant = "segmented", children, ...props }, ref) => (
  <TabsListContext.Provider value={{ variant: variant || "segmented" }}>
    <TabsPrimitive.List
      ref={ref}
      data-variant={variant || "segmented"}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    >
      {children}
    </TabsPrimitive.List>
  </TabsListContext.Provider>
))
TabsList.displayName = TabsPrimitive.List.displayName

const tabsTriggerVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        segmented:
          "rounded-[2px] px-3 py-1.5 text-xs text-brand-muted hover:text-brand-foreground border border-transparent data-[state=active]:bg-brand-surface data-[state=active]:text-brand-foreground data-[state=active]:font-semibold data-[state=active]:shadow-sm data-[state=active]:border-brand-border-subtle",
        line:
          "rounded-none border-b-2 border-transparent px-3 pb-2.5 pt-2 text-sm text-brand-muted hover:text-brand-foreground hover:border-brand-border/60 data-[state=active]:border-brand-primary data-[state=active]:text-brand-primary data-[state=active]:font-semibold -mb-px gap-2",
      },
    },
    defaultVariants: {
      variant: "segmented",
    },
  }
)

export interface TabsTriggerProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>,
    VariantProps<typeof tabsTriggerVariants> {}

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  TabsTriggerProps
>(({ className, variant: propVariant, ...props }, ref) => {
  const { variant: contextVariant } = React.useContext(TabsListContext)
  const variant = propVariant || contextVariant || "segmented"

  return (
    <TabsPrimitive.Trigger
      ref={ref}
      data-variant={variant}
      className={cn(tabsTriggerVariants({ variant }), className)}
      {...props}
    />
  )
})
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants, tabsTriggerVariants }
