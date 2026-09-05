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
            <div>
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
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    {actions}
                </div>
            )}
        </div>
    )
}
