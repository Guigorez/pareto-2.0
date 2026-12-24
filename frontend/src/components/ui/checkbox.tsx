"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { motion, useReducedMotion } from "framer-motion"
import { Check, Minus } from "lucide-react"

import { cn } from "@/lib/utils"

type CheckboxProps = React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & {
    size?: "sm" | "default"
}

const Checkbox = React.forwardRef<
    React.ElementRef<typeof CheckboxPrimitive.Root>,
    CheckboxProps
>(({ checked, className, size = "default", ...props }, ref) => {
    const shouldReduceMotion = useReducedMotion()

    return (
        <CheckboxPrimitive.Root
            ref={ref}
            checked={checked}
            data-size={size}
            className={cn(
                "peer shrink-0 rounded-sm border border-primary ring-offset-background transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.9] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground motion-reduce:transition-none motion-reduce:active:scale-100",
                size === "sm" ? "size-3.5" : "size-4",
                className
            )}
            {...props}
        >
            <CheckboxPrimitive.Indicator
                className={cn("flex items-center justify-center text-current")}
            >
                <motion.span
                    key={checked === "indeterminate" ? "indeterminate" : "checked"}
                    initial={shouldReduceMotion ? false : { scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={
                        shouldReduceMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 520, damping: 22, mass: 0.6 }
                    }
                    className="flex items-center justify-center will-change-transform"
                >
                    {checked === "indeterminate" ? (
                        <Minus className="size-3 stroke-[2.5]" />
                    ) : (
                        <Check className="size-3.5 stroke-[2.5]" />
                    )}
                </motion.span>
            </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
    )
})
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
