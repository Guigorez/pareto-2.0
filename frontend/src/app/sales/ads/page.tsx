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
        <div className="min-h-screen font-sans text-slate-900 pb-12">
            <div className="space-y-12 max-w-[1400px] mx-auto px-6 pt-12">

                {/* THE PROTAGONIST: THE TABLE */}
                <AdsWeeklyPlanner />
            </div>
        </div>
    )
}
