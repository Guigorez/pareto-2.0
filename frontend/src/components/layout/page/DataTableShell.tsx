import React from 'react'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'

export interface DataTableShellProps {
    title: React.ReactNode
    subtitle?: React.ReactNode
    count?: React.ReactNode
    headerActions?: React.ReactNode
    toolbar?: React.ReactNode
    children: React.ReactNode
    footer?: React.ReactNode
    className?: string
    id?: string
    isLoading?: boolean
    loadingRows?: number
    loadingCols?: number
    isEmpty?: boolean
    emptyState?: React.ReactNode
    emptyTitle?: string
    emptyDescription?: string
    emptyIcon?: React.ReactNode
    emptyAction?: React.ReactNode
}

export function DataTableShell({
    title,
    subtitle,
    count,
    headerActions,
    toolbar,
    children,
    footer,
    className,
    id,
    isLoading = false,
    loadingRows = 5,
    loadingCols = 5,
    isEmpty = false,
    emptyState,
    emptyTitle = "Nenhum registro encontrado",
    emptyDescription = "Não há dados disponíveis para os critérios selecionados.",
    emptyIcon,
    emptyAction,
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
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground tracking-tight">
                            {title}
                        </h3>
                        {count && (
                            <div className="text-xs text-muted-foreground font-mono">
                                {count}
                            </div>
                        )}
                    </div>
                    {subtitle && (
                        <p className="text-xs text-muted-foreground">
                            {subtitle}
                        </p>
                    )}
                </div>

                {headerActions && (
                    <div className="flex items-center gap-2">
                        {headerActions}
                    </div>
                )}
            </div>

            {/* Optional Search / Filter Toolbar */}
            {toolbar && (
                <div data-slot="table-toolbar" className="p-4 border-b border-border bg-card flex items-center justify-between gap-4 flex-wrap">
                    {toolbar}
                </div>
            )}

            {/* Overflow Table Container */}
            <div className="w-full overflow-x-auto">
                {isLoading ? (
                    <div className="p-4 space-y-3">
                        <div className="flex items-center gap-4 py-2 border-b border-border">
                            {Array.from({ length: loadingCols }).map((_, c) => (
                                <Skeleton key={`h-${c}`} className="h-4 flex-1" />
                            ))}
                        </div>
                        {Array.from({ length: loadingRows }).map((_, r) => (
                            <div key={`r-${r}`} className="flex items-center gap-4 py-3 border-b border-border/60">
                                {Array.from({ length: loadingCols }).map((_, c) => (
                                    <Skeleton key={`c-${r}-${c}`} className="h-4 flex-1" />
                                ))}
                            </div>
                        ))}
                    </div>
                ) : isEmpty ? (
                    <div className="p-8">
                        {emptyState || (
                            <EmptyState
                                size="sm"
                                title={emptyTitle}
                                description={emptyDescription}
                                icon={emptyIcon}
                                action={emptyAction}
                            />
                        )}
                    </div>
                ) : (
                    children
                )}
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
