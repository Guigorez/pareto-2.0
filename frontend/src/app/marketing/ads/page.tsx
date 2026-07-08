"use client"

import { AdsWeeklyPlanner } from "@/components/modules/sales/AdsWeeklyPlanner"
import { GuilherminaInsights } from "@/components/modules/sales/GuilherminaInsights"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { Loader2 } from "lucide-react"

function AdsContent() {
    const searchParams = useSearchParams()
    const activeTab = searchParams.get('tab') || 'planejamento'

    return (
        <div className="space-y-6 max-w-[1400px]">
            {activeTab === 'planejamento' ? (
                <AdsWeeklyPlanner />
            ) : (
                <GuilherminaInsights />
            )}
        </div>
    )
}

export default function AdsPage() {
    return (
        <Suspense fallback={<div className="flex justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>}>
            <AdsContent />
        </Suspense>
    )
}
