'use client'
import { BareButton } from "@/components/ui/button"

import React from 'react'
import Link from 'next/link'
import { ArrowUpRight, GripVertical } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { WIDGET_CATALOG, WidgetId, WidgetSize } from './types'

interface WidgetShellProps {
    id: WidgetId | string
    title?: string
    subtitle?: string
    sectorLabel?: string
    href?: string
    size?: WidgetSize
    isDraggable?: boolean
    dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
    action?: React.ReactNode
    children: React.ReactNode
    className?: string
}

export function WidgetShell({
    id,
    title,
    subtitle,
    sectorLabel,
    href,
    size = 'half',
    isDraggable = true,
    dragHandleProps,
    action,
    children,
    className = '',
}: WidgetShellProps) {
    const catalogInfo = WIDGET_CATALOG[id as WidgetId]
    const resolvedTitle = title || catalogInfo?.title || id
    const resolvedSubtitle = subtitle || catalogInfo?.description
    const resolvedSector = sectorLabel || catalogInfo?.sectorLabel || 'Módulo'
    const resolvedBadgeVariant = catalogInfo?.badgeVariant || 'secondary'
    const resolvedHref = href || catalogInfo?.href

    return (
        <section
            data-testid={`widget-card-${id}`}
            aria-label={resolvedTitle}
            className={`card-surface-elevated group relative flex flex-col justify-between bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 sm:p-5 hover:border-zinc-300 dark:hover:border-zinc-700/80 transition-all duration-200 ${
                size === 'full' ? 'col-span-1 md:col-span-2' : 'col-span-1'
            } ${className}`}
        >
            {/* Top Bar: Sector Badge, Drag Handle, Title & Deep Link */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border/60">
                <div className="flex items-center gap-2.5 min-w-0">
                    {isDraggable && (
                        <BareButton
                            type="button"
                            aria-label={`Reordenar ${resolvedTitle}`}
                            className="text-muted-foreground/50 hover:text-foreground cursor-grab active:cursor-grabbing p-1 -ml-1.5 rounded-md hover:bg-muted/50 transition-colors shrink-0"
                            {...dragHandleProps}
                        >
                            <GripVertical className="h-4 w-4" />
                        </BareButton>
                    )}
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant={resolvedBadgeVariant} size="xs" className="font-mono">
                                {resolvedSector}
                            </Badge>
                            <h3 className="text-sm font-semibold text-foreground tracking-tight truncate">
                                {resolvedTitle}
                            </h3>
                        </div>
                        {resolvedSubtitle && (
                            <p className="text-[11px] text-muted-foreground truncate max-w-md mt-0.5">
                                {resolvedSubtitle}
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {action}
                    {resolvedHref && (
                        <Link
                            href={resolvedHref}
                            className="inline-flex items-center justify-center p-1.5 text-muted-foreground hover:text-foreground rounded-md hover:bg-muted transition-colors"
                            title={`Abrir página detalhada de ${resolvedSector}`}
                            aria-label={`Navegar para ${resolvedSector}`}
                        >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                    )}
                </div>
            </div>

            {/* Widget Main Content Container */}
            <div className="pt-4 flex-1 flex flex-col justify-center">
                {children}
            </div>
        </section>
    )
}
