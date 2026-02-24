"use client"

import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
// import { toggleVariants } from "@/components/ui/toggle" 
// Since toggle might not export variants, let's redefine similar style or just omit variant for now and see.
// Standard shadcn toggle-group usually relies on toggle variants. 
// Let's check if toggle exists. 
// For now, I will create a basic version without toggleVariants dependency if possible, or define contexts.
// Actually, let's just use standard shadcn code but define variants inline if needed, or assume toggle is present.
// I'll check toggle first.

const ToggleGroupContext = React.createContext<VariantProps<any>>({
    size: "default",
    variant: "default",
})

const ToggleGroup = React.forwardRef<
    React.ElementRef<typeof ToggleGroupPrimitive.Root>,
    React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root> &
    { variant?: "default" | "outline", size?: "default" | "sm" | "lg" }
>(({ className, variant, size, children, ...props }, ref) => (
    <ToggleGroupPrimitive.Root
        ref={ref}
        className={cn("flex items-center justify-center gap-1", className)}
        {...props}
    >
        <ToggleGroupContext.Provider value={{ variant, size }}>
            {children}
        </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
))

ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName

const ToggleGroupItem = React.forwardRef<
    React.ElementRef<typeof ToggleGroupPrimitive.Item>,
    React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item> &
    { variant?: "default" | "outline", size?: "default" | "sm" | "lg" }
>(({ className, children, variant, size, ...props }, ref) => {
    const context = React.useContext(ToggleGroupContext)

    return (
        <ToggleGroupPrimitive.Item
            ref={ref}
            className={cn(
                "inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors hover:bg-muted hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-accent data-[state=on]:text-accent-foreground",
                // variant === "default" && "bg-transparent",
                // variant === "outline" && "border border-input bg-transparent hover:bg-accent hover:text-accent-foreground",
                size === "default" && "h-10 px-3",
                size === "sm" && "h-9 px-2.5",
                size === "lg" && "h-11 px-5",
                className
            )}
            {...props}
        >
            {children}
        </ToggleGroupPrimitive.Item>
    )
})

ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName

export { ToggleGroup, ToggleGroupItem }
