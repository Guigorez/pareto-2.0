"use client"

import * as React from "react"
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group"
import { motion, useReducedMotion } from "framer-motion"
import { Circle } from "lucide-react"

import { cn } from "@/lib/utils"

const RadioGroup = React.forwardRef<
    React.ElementRef<typeof RadioGroupPrimitive.Root>,
    React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>
>(({ className, ...props }, ref) => {
    return (
        <RadioGroupPrimitive.Root
            className={cn("grid gap-2", className)}
            {...props}
            ref={ref}
        />
    )
})
RadioGroup.displayName = RadioGroupPrimitive.Root.displayName

const RadioGroupItem = React.forwardRef<
    React.ElementRef<typeof RadioGroupPrimitive.Item>,
    React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item> & { size?: "sm" | "default" }
>(({ className, size = "default", ...props }, ref) => {
    const shouldReduceMotion = useReducedMotion()

    return (
        <RadioGroupPrimitive.Item
            ref={ref}
            data-size={size}
            className={cn(
                "aspect-square cursor-pointer select-none rounded-full border border-primary text-primary ring-offset-background transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.9] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100",
                size === "sm" ? "size-3.5" : "size-4",
                className
            )}
            {...props}
        >
            <RadioGroupPrimitive.Indicator className="flex h-full w-full items-center justify-center">
                <motion.span
                    initial={shouldReduceMotion ? false : { scale: 0.2, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={
                        shouldReduceMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 460, damping: 18, mass: 0.65 }
                    }
                    className="flex items-center justify-center will-change-transform"
                >
                    <Circle className="h-2.5 w-2.5 fill-current text-current" />
                </motion.span>
            </RadioGroupPrimitive.Indicator>
        </RadioGroupPrimitive.Item>
    )
})
RadioGroupItem.displayName = RadioGroupPrimitive.Item.displayName

export { RadioGroup, RadioGroupItem }
