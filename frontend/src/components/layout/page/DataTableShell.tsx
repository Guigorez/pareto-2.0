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
                "card-surface-elevated rounded-xl border border-[var(--surface-border)] bg-card shadow-xs overflow-hidden min-w-0 w-full",
                className
            )}
        >
            {/* Standard Card Header */}
            <div className="px-3.5 py-3 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--surface-border)] bg-card">
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm leading-5 font-semibold text-foreground tracking-tight">
                            {title}
                        </h3>
                        {count && (
                            <div className="text-xs text-muted-foreground tabular-nums">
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
                <div data-slot="table-toolbar" className="p-3 sm:p-4 border-b border-[var(--surface-border)] bg-card flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
                    {toolbar}
                </div>
            )}

            {/* Overflow Table Container */}
            <div
                key={isLoading ? 'loading' : isEmpty ? 'empty' : 'data'}
                className="w-full overflow-x-auto animate-in fade-in duration-300 fill-mode-backwards motion-reduce:animate-none"
                style={{ animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
                {isLoading ? (
                    <div className="p-4 space-y-3">
                        <div className="flex items-center gap-4 py-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                            {Array.from({ length: loadingCols }).map((_, c) => (
                                <Skeleton key={`h-${c}`} className="h-4 flex-1" />
                            ))}
                        </div>
                        {Array.from({ length: loadingRows }).map((_, r) => (
                            <div key={`r-${r}`} className="flex items-center gap-4 py-3 border-b border-zinc-200/60 dark:border-zinc-800/60">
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
                <div className="px-4 py-3 sm:px-5 border-t border-[var(--surface-border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between flex-wrap gap-3 sm:gap-4 text-xs text-muted-foreground bg-card">
                    {footer}
                </div>
            )}
        </div>
    )
}
