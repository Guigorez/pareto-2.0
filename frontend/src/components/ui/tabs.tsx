"use client"
import { BareButton } from "@/components/ui/button"

import * as React from "react"
import Link from "next/link"
import { motion, useReducedMotion } from "framer-motion"
import { cva, type VariantProps } from "class-variance-authority"
import { Tabs as TabsPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-[orientation=horizontal]:flex-col",
        className
      )}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  "group/tabs-list text-muted-foreground inline-flex items-center group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col",
  {
    variants: {
      variant: {
        default: "w-full justify-start gap-6 border-b border-border bg-transparent p-0 rounded-none -mb-px overflow-x-auto",
        line: "w-full justify-start gap-6 border-b border-border bg-transparent p-0 rounded-none -mb-px overflow-x-auto",
        pills: "rounded-lg p-1 bg-muted/40 border border-border group-data-[orientation=horizontal]/tabs:h-9 w-fit max-w-full overflow-x-auto no-scrollbar justify-center gap-1",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <TabsPrimitive.Trigger
      asChild
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex items-center justify-center gap-2 text-xs font-medium whitespace-nowrap select-none transition-[color,border-color,background-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // Default / Line (Planejamento Underline Tab Bar)
        "group-data-[variant=default]/tabs-list:border-b-2 group-data-[variant=default]/tabs-list:border-transparent group-data-[variant=default]/tabs-list:py-3 group-data-[variant=default]/tabs-list:px-1 group-data-[variant=default]/tabs-list:text-muted-foreground group-data-[variant=default]/tabs-list:hover:text-foreground group-data-[variant=default]/tabs-list:hover:border-border/60 group-data-[variant=default]/tabs-list:data-[state=active]:border-primary group-data-[variant=default]/tabs-list:data-[state=active]:text-primary group-data-[variant=default]/tabs-list:data-[state=active]:font-semibold group-data-[variant=default]/tabs-list:-mb-px",
        "group-data-[variant=line]/tabs-list:border-b-2 group-data-[variant=line]/tabs-list:border-transparent group-data-[variant=line]/tabs-list:py-3 group-data-[variant=line]/tabs-list:px-1 group-data-[variant=line]/tabs-list:text-muted-foreground group-data-[variant=line]/tabs-list:hover:text-foreground group-data-[variant=line]/tabs-list:hover:border-border/60 group-data-[variant=line]/tabs-list:data-[state=active]:border-primary group-data-[variant=line]/tabs-list:data-[state=active]:text-primary group-data-[variant=line]/tabs-list:data-[state=active]:font-semibold group-data-[variant=line]/tabs-list:-mb-px",
        // Pills Variant (fallback)
        "group-data-[variant=pills]/tabs-list:rounded-md group-data-[variant=pills]/tabs-list:px-2.5 group-data-[variant=pills]/tabs-list:py-1 group-data-[variant=pills]/tabs-list:text-muted-foreground group-data-[variant=pills]/tabs-list:hover:text-foreground group-data-[variant=pills]/tabs-list:data-[state=active]:bg-card group-data-[variant=pills]/tabs-list:data-[state=active]:text-foreground group-data-[variant=pills]/tabs-list:data-[state=active]:font-semibold",
        className
      )}
      {...props}
    >
      <motion.button
        type="button"
        whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
        transition={{ type: "spring", stiffness: 520, damping: 34, mass: 0.6 }}
      >
        {children}
      </motion.button>
    </TabsPrimitive.Trigger>
  )
}

function TabsContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <TabsPrimitive.Content
      asChild
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    >
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
        }
      >
        {children}
      </motion.div>
    </TabsPrimitive.Content>
  )
}

export interface UnderlineTabItem {
  id: string
  label: string
  icon?: React.ComponentType<{ className?: string }>
  count?: number | null
  href?: string
}

export function UnderlineTabs({
  tabs,
  activeTab,
  onTabChange,
  className,
  actions,
  layoutId,
  indicatorClassName,
  activeColorClass,
}: {
  tabs: UnderlineTabItem[]
  activeTab: string
  onTabChange?: (id: string) => void
  className?: string
  actions?: React.ReactNode
  layoutId?: string
  indicatorClassName?: string
  activeColorClass?: string
}) {
  const generatedId = React.useId()
  const activeLayoutId = layoutId || `underlineTabsIndicator-${generatedId}`
  const shouldReduceMotion = useReducedMotion()

  return (
    <div className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border mb-4", className)}>
      <div className="flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar -mb-px">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          const Icon = tab.icon
          const content = (
            <>
              {Icon && (
                <Icon
                  className={cn(
                    "w-4 h-4 transition-colors",
                    isActive 
                      ? activeColorClass || "text-primary" 
                      : "text-muted-foreground"
                  )}
                />
              )}
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count !== null && tab.count > 0 && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full transition-colors",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {tab.count}
                </span>
              )}
              {isActive && (
                <motion.div
                  layoutId={activeLayoutId}
                  initial={false}
                  aria-hidden="true"
                  className={cn("pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full z-10", indicatorClassName)}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 520, damping: 38, mass: 0.7 }
                  }
                />
              )}
            </>
          )

          const tabClasses = cn(
            "relative flex items-center gap-2 py-3 text-xs font-medium select-none transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer whitespace-nowrap",
            isActive
              ? cn("font-semibold", activeColorClass || "text-primary")
              : "text-muted-foreground hover:text-foreground"
          )

          if (tab.href) {
            return (
              <Link
                key={tab.id}
                href={tab.href}
                onClick={() => onTabChange?.(tab.id)}
                className={tabClasses}
              >
                {content}
              </Link>
            )
          }

          return (
            <BareButton
              key={tab.id}
              type="button"
              onClick={() => onTabChange?.(tab.id)}
              className={tabClasses}
            >
              {content}
            </BareButton>
          )
        })}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
export * from "./segmented-control"
