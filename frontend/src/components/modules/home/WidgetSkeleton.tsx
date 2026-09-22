'use client'

import React from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { WidgetId } from './types'

interface WidgetSkeletonProps {
    type: WidgetId | string
}

export function WidgetSkeleton({ type }: WidgetSkeletonProps) {
    if (type === 'my_day') {
        return (
            <div data-testid="widget-skeleton-my_day" className="space-y-4 py-2">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-5 w-24" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <Skeleton className="h-16 rounded-lg" />
                    <Skeleton className="h-16 rounded-lg" />
                    <Skeleton className="h-16 rounded-lg" />
                </div>
                <div className="space-y-2 pt-1">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                </div>
            </div>
        )
    }

    if (type === 'sales_mtd') {
        return (
            <div data-testid="widget-skeleton-sales_mtd" className="space-y-4 py-2">
                <div className="flex items-baseline justify-between">
                    <div className="space-y-1">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-8 w-36" />
                    </div>
                    <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-28 w-full rounded-lg" />
                <div className="grid grid-cols-2 gap-2">
                    <Skeleton className="h-10 rounded-md" />
                    <Skeleton className="h-10 rounded-md" />
                </div>
            </div>
        )
    }

    if (type === 'finance_dre') {
        return (
            <div data-testid="widget-skeleton-finance_dre" className="space-y-4 py-2">
                <div className="flex items-baseline justify-between">
                    <div className="space-y-1">
                        <Skeleton className="h-3 w-24" />
                        <Skeleton className="h-8 w-32" />
                    </div>
                    <Skeleton className="h-5 w-20" />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2">
                    <Skeleton className="h-14 rounded-lg" />
                    <Skeleton className="h-14 rounded-lg" />
                </div>
                <Skeleton className="h-4 w-3/4 mt-2" />
            </div>
        )
    }

    if (type === 'purchase_rupture') {
        return (
            <div data-testid="widget-skeleton-purchase_rupture" className="space-y-3 py-2">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-4 w-12" />
                </div>
                <div className="space-y-2">
                    <Skeleton className="h-11 w-full rounded-md" />
                    <Skeleton className="h-11 w-full rounded-md" />
                    <Skeleton className="h-11 w-full rounded-md" />
                </div>
            </div>
        )
    }

    if (type === 'operations') {
        return (
            <div data-testid="widget-skeleton-operations" className="space-y-3 py-2">
                <div className="grid grid-cols-2 gap-3">
                    <Skeleton className="h-14 rounded-lg" />
                    <Skeleton className="h-14 rounded-lg" />
                </div>
                <div className="space-y-2 pt-1">
                    <Skeleton className="h-10 w-full rounded-md" />
                    <Skeleton className="h-10 w-full rounded-md" />
                </div>
            </div>
        )
    }

    // Default or Executive
    return (
        <div data-testid={`widget-skeleton-${type}`} className="space-y-4 py-2">
            <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-5 w-20" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Skeleton className="h-16 rounded-lg" />
                <Skeleton className="h-16 rounded-lg" />
                <Skeleton className="h-16 rounded-lg" />
                <Skeleton className="h-16 rounded-lg" />
            </div>
            <Skeleton className="h-3 w-2/3" />
        </div>
    )
}
