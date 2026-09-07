import React from 'react'
import { cn } from '@/lib/utils'

interface DataTableShellProps {
    title: React.ReactNode
    count?: React.ReactNode
    toolbar?: React.ReactNode
    children: React.ReactNode
    footer?: React.ReactNode
    className?: string
    id?: string
}

export function DataTableShell({
    title,
    count,
    toolbar,
    children,
    footer,
    className,
    id,
}: DataTableShellProps) {
    return (
        <div
            id={id}
            data-slot="data-table-shell"
            className={cn(
                "bg-card border border-border rounded-lg overflow-hidden shadow-2xs min-w-0 w-full",
                className
            )}
        >
            {/* Standard Card Header */}
            <div className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-3 border-b border-border bg-muted/20">
                <h3 className="text-sm font-semibold text-foreground tracking-tight">
                    {title}
                </h3>
                {count && (
                    <div className="text-xs text-muted-foreground font-mono">
                        {count}
                    </div>
                )}
            </div>

            {/* Optional Search / Filter Toolbar */}
            {toolbar && (
                <div className="p-4 border-b border-border bg-card flex items-center justify-between gap-4 flex-wrap">
                    {toolbar}
                </div>
            )}

            {/* Overflow Table Container */}
            <div className="w-full overflow-x-auto">
                {children}
            </div>

            {/* Optional Footer / Pagination */}
            {footer && (
                <div className="px-4 py-3 sm:px-6 border-t border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between flex-wrap gap-3 sm:gap-4 text-xs text-muted-foreground bg-card">
                    {footer}
                </div>
            )}
        </div>
    )
}
