"use strict";
"use client";

import * as React from "react"
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area"

import { cn } from "@/lib/utils"

type ScrollAreaMode = NonNullable<
    React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>["type"]
>

const ScrollAreaModeContext = React.createContext<ScrollAreaMode | null>(null)

const ScrollArea = React.forwardRef<
    React.ElementRef<typeof ScrollAreaPrimitive.Root>,
    React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>
>(({ className, children, type, ...props }, ref) => (
    <ScrollAreaModeContext.Provider value={type ?? "hover"}>
        <ScrollAreaPrimitive.Root
            ref={ref}
            type={type}
            className={cn("relative overflow-hidden", className)}
            {...props}
        >
            <ScrollAreaPrimitive.Viewport className="h-full w-full rounded-[inherit]">
                {children}
            </ScrollAreaPrimitive.Viewport>
            <ScrollBar />
            <ScrollAreaPrimitive.Corner className="pointer-events-none" />
        </ScrollAreaPrimitive.Root>
    </ScrollAreaModeContext.Provider>
))
ScrollArea.displayName = ScrollAreaPrimitive.Root.displayName

const ScrollBar = React.forwardRef<
    React.ElementRef<typeof ScrollAreaPrimitive.Scrollbar>,
    React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Scrollbar>
>(({ className, orientation = "vertical", forceMount, ...props }, ref) => {
    const mode = React.useContext(ScrollAreaModeContext)
    const isManaged = mode !== null
    const isAlwaysMode = mode === "always"

    return (
        <ScrollAreaPrimitive.Scrollbar
            ref={ref}
            orientation={orientation}
            forceMount={forceMount ?? (isManaged ? true : undefined)}
            className={cn(
                "flex touch-none select-none will-change-[opacity] transition-[opacity,transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                orientation === "vertical" &&
                "h-full w-2.5 border-l border-l-transparent p-px",
                orientation === "horizontal" &&
                "h-2.5 flex-col border-t border-t-transparent p-px",
                isManaged &&
                (isAlwaysMode
                    ? "opacity-100"
                    : "pointer-events-none opacity-0 data-[state=hidden]:pointer-events-none data-[state=hidden]:opacity-0 data-[state=visible]:pointer-events-auto data-[state=visible]:opacity-100"),
                className
            )}
            {...props}
        >
            <ScrollAreaPrimitive.Thumb className="relative flex-1 rounded-full bg-border transition-[background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:bg-muted-foreground/35 active:bg-muted-foreground/45 motion-reduce:transition-none" />
        </ScrollAreaPrimitive.Scrollbar>
    )
})
ScrollBar.displayName = ScrollAreaPrimitive.Scrollbar.displayName

export { ScrollArea, ScrollBar }
