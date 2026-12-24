import React from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
    title: React.ReactNode
    subtitle?: React.ReactNode
    actions?: React.ReactNode
    className?: string
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
    return (
        <div data-slot="page-header" className={cn(
            "flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 flex-wrap mb-4 sm:mb-6",
            className
        )}>
            <div
                className="min-w-0 animate-in fade-in slide-in-from-bottom-1 duration-500 fill-mode-backwards motion-reduce:animate-none"
                style={{ animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
                <h1 className="text-base sm:text-lg leading-6 font-semibold tracking-tight text-foreground">
                    {title}
                </h1>
                {subtitle && (
                    <div className="text-xs leading-5 text-muted-foreground mt-1">
                        {subtitle}
                    </div>
                )}
            </div>

            {actions && (
                <div
                    data-slot="page-actions"
                    style={{ animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)', animationDelay: '70ms' }}
                    className="flex w-full sm:w-auto min-w-0 items-center gap-2 flex-wrap sm:flex-nowrap animate-in fade-in slide-in-from-bottom-1 duration-500 fill-mode-backwards motion-reduce:animate-none [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:h-9 [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:min-h-9 [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:max-sm:h-9 [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:max-sm:min-h-9 [&_[data-slot=select-trigger]:not([data-size=sm])]:h-9 [&_[data-slot=select-trigger]:not([data-size=sm])]:min-h-9 [&_[data-slot=select-trigger]:not([data-size=sm])]:max-sm:h-9 [&_[data-slot=select-trigger]:not([data-size=sm])]:max-sm:min-h-9"
                >
                    {actions}
                </div>
            )}
        </div>
    )
}
