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


import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { GuilherminaInsights } from '@/components/modules/sales/GuilherminaInsights'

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
            <div className="space-y-6 max-w-[1400px] mx-auto px-6 pt-12">
                <Tabs defaultValue="planejamento" className="w-full">
                    <div className="mb-8">
                        <TabsList variant="line" className="flex justify-start gap-6 border-b border-gray-200/60 pb-px w-full h-auto">
                            <TabsTrigger value="planejamento" className="flex-none px-1 pb-3 text-[14px] font-bold data-[state=active]:text-[#0070f3]">
                                Planejamento Diário
                            </TabsTrigger>
                            <TabsTrigger value="guilhermina" className="flex-none px-1 pb-3 text-[14px] font-bold data-[state=active]:text-slate-900">
                                Guilhermina AI
                            </TabsTrigger>
                        </TabsList>
                    </div>

                    <TabsContent value="planejamento" className="mt-0 outline-none">
                        <AdsWeeklyPlanner />
                    </TabsContent>

                    <TabsContent value="guilhermina" className="mt-0 outline-none">
                        <GuilherminaInsights />
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    )
}
