'use client'

import {
    Zap,
    RefreshCcw,
    Loader2
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdsWeeklyPlanner } from '@/components/modules/sales/AdsWeeklyPlanner'
import {
    useAdsDailySnapshots,
    useAdsSafetyProfiles,
} from '@/hooks/use-ads'


export default function AdsPage() {
    const today = new Date()
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const filters = {
        start_date: monthStart.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
    }

    const {
                isLoading: loadingSnapshots,
        refetch: refetchSnapshots,
        isFetching: fetchingSnapshots,
    } = useAdsDailySnapshots(filters)

    const {
                isLoading: loadingSafety,
        refetch: refetchSafety,
        isFetching: fetchingSafety,
    } = useAdsSafetyProfiles({ window_days: 90 })

    const isLoading = loadingSnapshots || loadingSafety
    const isRefreshing = fetchingSnapshots || fetchingSafety

    if (isLoading) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="h-8 w-8 animate-spin text-[#171717]" />
                    <p className="text-sm font-medium text-[#666666]">Building your operational desk...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-12 max-w-[1400px] mx-auto">
            {/* Header Section */}
            <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-4">
                    <div className="flex items-center gap-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fafafa] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] text-[10px] font-bold uppercase tracking-[0.2em] text-[#666666]">
                            <Zap className="h-3 w-3 text-[#0a72ef]" />
                            Operational Protagonist
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded-full text-[10px] font-bold uppercase tracking-widest text-[#999999] hover:bg-[#fafafa]"
                            onClick={() => {
                                void refetchSnapshots()
                                void refetchSafety()
                            }}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <RefreshCcw className="mr-2 h-3 w-3" />}
                            Sync Data
                        </Button>
                    </div>
                    <h1 className="text-5xl font-semibold tracking-tighter text-[#171717] lg:text-6xl">
                        Mesa Semanal ADS.
                    </h1>
                    <p className="max-w-[600px] text-lg text-[#666666] leading-relaxed">
                        O centro de comando da sua operação. Planeje a semana e execute o dia em uma única grade de alta performance.
                    </p>
                </div>


            </div>

            {/* THE PROTAGONIST: THE TABLE */}
            <AdsWeeklyPlanner />

        </div>
    )
}
