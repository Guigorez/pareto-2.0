"use client"

import { GuilherminaInsights } from "@/components/modules/sales/GuilherminaInsights"
import { Suspense } from "react"
import { Loader2 } from "lucide-react"

export default function GuilherminaPage() {
    return (
        <div className="space-y-6 max-w-[1400px]">
            <Suspense fallback={<div className="flex justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>}>
                <GuilherminaInsights />
            </Suspense>
        </div>
    )
}
