"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { Check, Minus } from "lucide-react"

import { cn } from "@/lib/utils"

type CheckboxProps = React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & {
    size?: "sm" | "default"
}

const Checkbox = React.forwardRef<
    React.ElementRef<typeof CheckboxPrimitive.Root>,
    CheckboxProps
>(({ checked, className, size = "default", ...props }, ref) => (
    <CheckboxPrimitive.Root
        ref={ref}
        checked={checked}
        data-size={size}
        className={cn(
            "peer shrink-0 rounded-sm border border-primary ring-offset-background transition-all duration-100 ease-out active:scale-[0.92] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground",
            size === "sm" ? "size-3.5" : "size-4",
            className
        )}
        {...props}
    >
        <CheckboxPrimitive.Indicator
            className={cn("flex items-center justify-center text-current animate-in zoom-in-50 duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]")}
        >
            {checked === "indeterminate" ? (
                <Minus className="size-3 stroke-[2.5]" />
            ) : (
                <Check className="size-3.5 stroke-[2.5]" />
            )}
        </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
