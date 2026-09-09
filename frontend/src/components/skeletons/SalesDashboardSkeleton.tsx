import React from "react"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"

export function SalesDashboardSkeleton({ className }: { className?: string }) {
    return (
        <div className={cn("relative overflow-hidden transition-colors w-full", className)}>
            <div id="dashboard-content-skeleton" className="relative z-10 bg-transparent rounded-lg min-w-0 w-full mx-auto space-y-6">
                
                {/* 1. Date Filter Bar & Title Skeleton */}
                <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="space-y-1.5">
                        <Skeleton className="h-6 w-52" />
                        <Skeleton className="h-3.5 w-36" />
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                        {/* Status sync pill */}
                        <Skeleton className="h-9 w-44 hidden sm:block" />
                        {/* Date range button */}
                        <Skeleton className="h-9 w-56" />
                        {/* Exibição button */}
                        <Skeleton className="h-9 w-28" />
                        {/* Exportar button */}
                        <Skeleton className="h-9 w-28" />
                    </div>
                </div>

                {/* 2. Hero 4-Card Row Skeleton */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full items-stretch">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            {/* Card Header */}
                            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between">
                                <Skeleton className="h-3.5 w-28" />
                                <Skeleton className="h-4 w-12" />
                            </div>
                            {/* Card Body */}
                            <div className="p-4 space-y-2">
                                <Skeleton className="h-7 w-32" />
                                <Skeleton className="h-3 w-24" />
                            </div>
                        </div>
                    ))}
                </div>

                {/* 3. Main Multi-Line Chart Skeleton */}
                <div className="flex flex-col justify-between border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0 w-full">
                    {/* Header Bar */}
                    <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-border bg-muted/20 flex-wrap">
                        <div className="space-y-1.5">
                            <Skeleton className="h-3 w-40" />
                            <Skeleton className="h-5 w-32" />
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <Skeleton className="w-2.5 h-2.5 rounded-full" />
                                <Skeleton className="h-3 w-24" />
                            </div>
                            <div className="flex items-center gap-2">
                                <Skeleton className="w-2.5 h-2.5 rounded-full" />
                                <Skeleton className="h-3 w-24" />
                            </div>
                        </div>
                    </div>

                    {/* Chart Area */}
                    <div className="p-6">
                        <div className="h-[240px] w-full flex items-end gap-3 pt-6 pb-2 px-2 border-b border-border/40">
                            {[40, 65, 50, 85, 45, 90, 75, 60, 95, 70, 80, 65, 85, 100, 75, 90, 60, 80, 95, 85].map((heightPct, idx) => (
                                <div key={idx} className="flex-1 flex flex-col justify-end items-center gap-1.5 h-full">
                                    <Skeleton
                                        className="w-full rounded-t"
                                        style={{ height: `${heightPct}%` }}
                                    />
                                    <Skeleton className="h-2 w-4 rounded-xs" />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* 4. Bottom Grid: Table (8 cols) + Side Cards (4 cols) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    
                    {/* Left: Top Products Table (8 cols) */}
                    <div className="lg:col-span-8 flex flex-col min-w-0">
                        <div className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0 w-full">
                            {/* Table Header Bar */}
                            <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-border bg-muted/20 flex-wrap">
                                <Skeleton className="h-4 w-36" />
                                <Skeleton className="h-8 w-48" />
                            </div>

                            {/* Table Column Headers */}
                            <div className="grid grid-cols-12 px-6 py-3 border-b border-border/60 bg-muted/10 gap-2">
                                <Skeleton className="col-span-6 h-3 w-28" />
                                <Skeleton className="col-span-2 h-3 w-16 ml-auto" />
                                <Skeleton className="col-span-2 h-3 w-12 ml-auto" />
                                <Skeleton className="col-span-2 h-3 w-14 ml-auto" />
                            </div>

                            {/* Table Rows (6 rows) */}
                            <div className="divide-y divide-border/40">
                                {[1, 2, 3, 4, 5, 6].map((row) => (
                                    <div key={row} className="grid grid-cols-12 px-6 py-3.5 items-center gap-2">
                                        <div className="col-span-6 flex items-center gap-3">
                                            <Skeleton className="w-9 h-9 rounded-md shrink-0" />
                                            <div className="space-y-1.5 flex-1 min-w-0">
                                                <Skeleton className="h-3.5 w-3/4" />
                                                <Skeleton className="h-2.5 w-1/3" />
                                            </div>
                                        </div>
                                        <div className="col-span-2 flex justify-end">
                                            <Skeleton className="h-4 w-16" />
                                        </div>
                                        <div className="col-span-2 flex justify-end">
                                            <Skeleton className="h-3.5 w-10" />
                                        </div>
                                        <div className="col-span-2 flex justify-end">
                                            <Skeleton className="h-4 w-12" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right: Side Cards (4 cols) */}
                    <div className="lg:col-span-4 flex flex-col gap-6 min-w-0">
                        
                        {/* Card 1: Canais (Pipeline Distribution) */}
                        <div className="flex flex-col border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0">
                            <div className="px-6 py-4 border-b border-border bg-muted/20">
                                <Skeleton className="h-4 w-24" />
                            </div>
                            <div className="p-6 space-y-4">
                                {/* Segmented bar placeholder */}
                                <Skeleton className="h-2 w-full rounded-full" />
                                {/* Channel items */}
                                <div className="space-y-3 pt-2">
                                    {[1, 2, 3, 4].map((ch) => (
                                        <div key={ch} className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <Skeleton className="w-2.5 h-2.5 rounded-xs" />
                                                <Skeleton className="h-3 w-20" />
                                            </div>
                                            <Skeleton className="h-3 w-10" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Card 2: Localização */}
                        <div className="flex flex-col justify-between border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0">
                            <div className="px-6 py-4 flex items-center justify-between border-b border-border bg-muted/20">
                                <Skeleton className="h-4 w-28" />
                                <Skeleton className="h-6 w-20" />
                            </div>
                            <div className="p-6 space-y-3.5">
                                {[1, 2, 3, 4, 5].map((loc) => (
                                    <div key={loc} className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <Skeleton className="h-3 w-24" />
                                            <Skeleton className="h-3 w-20" />
                                        </div>
                                        <div className="h-1.5 w-full bg-muted/30 rounded-full overflow-hidden">
                                            <Skeleton className="h-full rounded-full" style={{ width: `${80 - loc * 12}%` }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>

                </div>

            </div>
        </div>
    )
}
