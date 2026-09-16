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
            "flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 flex-wrap mb-5 sm:mb-6",
            className
        )}>
            <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-foreground font-display">
                    {title}
                </h1>
                {subtitle && (
                    <div className="text-xs text-muted-foreground mt-0.5 font-mono">
                        {subtitle}
                    </div>
                )}
            </div>

            {actions && (
                <div
                    data-slot="page-actions"
                    className="flex min-w-0 items-center gap-2 flex-wrap sm:flex-nowrap [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:h-9 [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:min-h-9 [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs]):not([data-size=sm]):not([data-size=filter]):not([data-size=segmented])]:max-sm:h-11 [&_[data-slot=select-trigger]:not([data-size=sm])]:h-9 [&_[data-slot=select-trigger]:not([data-size=sm])]:min-h-9 [&_[data-slot=select-trigger]:not([data-size=sm])]:max-sm:h-11"
                >
                    {actions}
                </div>
            )}
        </div>
    )
}
