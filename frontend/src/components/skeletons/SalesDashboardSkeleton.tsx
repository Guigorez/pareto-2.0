"use client"

import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"

export function SalesDashboardSkeleton({ className }: { className?: string }) {
    return (
        <div className={cn(styles.content, className)} role="status" aria-label="Carregando vendas">
            <div className={styles.heading}>
                <div className="space-y-2"><Skeleton className="h-8 w-32" /><Skeleton className="h-3 w-44" /></div>
                <div className="flex gap-2 flex-wrap"><Skeleton className="h-8 w-40" /><Skeleton className="h-8 w-28" /><Skeleton className="h-8 w-24" /></div>
            </div>
            <div className={styles.filters}><Skeleton className="h-9 w-full max-w-80" /><Skeleton className="h-9 w-40" /></div>
            <div className={styles.metrics}>
                {[0, 1, 2, 3].map((item) => <div className={styles.metric} key={item}><Skeleton className="h-3 w-20" /><Skeleton className="h-8 w-28 my-3 max-w-full" /><Skeleton className="h-3 w-24 max-w-full" /></div>)}
            </div>
            <div className={styles.analysis}>
                <div className={styles.panel}>
                    <div className={styles.panelHeading}><Skeleton className="h-4 w-36" /><Skeleton className="h-8 w-40" /></div>
                    <div className="p-5"><Skeleton className="h-64 w-full" /></div>
                </div>
                <div className={styles.panel}>
                    <div className={styles.panelHeading}><Skeleton className="h-4 w-28" /></div>
                    <div className={styles.distributionControls}><Skeleton className="h-8 w-48 max-w-full" /></div>
                    <div className={styles.rankings}>
                        {[0, 1, 2, 3, 4].map((item) => <div key={item} className="space-y-2"><Skeleton className="h-3 w-28" /><Skeleton className="h-2.5 w-36 max-w-full" /><Skeleton className="h-1 w-full" /></div>)}
                    </div>
                </div>
            </div>
            <div className={styles.products}>
                <div className={styles.tableHeading}><Skeleton className="h-4 w-28" /><Skeleton className="h-3 w-24" /></div>
                <div className="divide-y divide-border">
                    {[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="flex items-center justify-between gap-4 p-4"><div className="space-y-2 min-w-0"><Skeleton className="h-3 w-56 max-w-full" /><Skeleton className="h-2.5 w-20" /></div><Skeleton className="h-4 w-20 shrink-0" /></div>)}
                </div>
            </div>
        </div>
    )
}
