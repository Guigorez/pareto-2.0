'use client'

import { useState } from "react"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useAdsDashboard } from "@/hooks/use-ads"
import { Loader2, AlertCircle } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import { SalesViewV1 } from "./components/SalesViewV1"
import { SalesViewV3_Enhanced } from "./components/SalesViewV3_Enhanced"
import { SalesViewV5 } from "./components/SalesViewV5"
import { SalesViewV5B } from "./components/SalesViewV5B"
import { SalesViewV5C } from "./components/SalesViewV5C"
import { SalesViewV5D } from "./components/SalesViewV5D"
import { SalesViewV5E } from "./components/SalesViewV5E"

export default function SandboxSalesPage() {
    const [activeTab, setActiveTab] = useState<'v1' | 'v3_plus' | 'v5' | 'v5b' | 'v5c' | 'v5d' | 'v5e'>('v5')

    const startDate = new Date(new Date().setHours(0,0,0,0))
    const endDate = new Date(new Date().setHours(23,59,59,999))
    
    const toLocalDateString = (value: Date) => {
        const year = value.getFullYear()
        const month = String(value.getMonth() + 1).padStart(2, '0')
        const day = String(value.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })
    const { data: adsDashboard } = useAdsDashboard({
        start_date: toLocalDateString(startDate),
        end_date: toLocalDateString(endDate),
    })

    if (isLoading) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#000000]">
                <Loader2 className="h-8 w-8 text-[#ededed] animate-spin" />
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="flex h-screen items-center justify-center bg-[#000000] p-4">
                <Alert variant="destructive" className="max-w-md bg-[#0a0a0a] border-red-500/50 text-red-400">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Erro ao carregar dados</AlertTitle>
                    <AlertDescription>
                        Falha ao conectar com o servidor.
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/20">
            {/* The Vercel Navbar Equivalent */}
            <div className="sticky top-0 z-50 backdrop-blur-md bg-[#000]/80 border-b border-white/[0.08] px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-full bg-white" />
                        <span className="font-bold text-sm tracking-tight text-[#ededed]">PARETO OS</span>
                    </div>
                    <span className="text-white/20">/</span>
                    <span className="text-white/60 text-sm font-medium">Sandbox Sales</span>
                </div>
                
                {/* Visual Options Selector */}
                <div className="flex bg-[#0a0a0a] border border-white/[0.08] rounded-lg p-1 overflow-x-auto">
                    {[
                        { id: 'v1', label: 'V1: Terminal' },
                        { id: 'v3_plus', label: 'V3+: Enhanced' },
                        { id: 'v5', label: 'V5: Wide Table' },
                        { id: 'v5b', label: 'V5B: Left Sidebar' },
                        { id: 'v5c', label: 'V5C: Full Width' },
                        { id: 'v5d', label: 'V5D: Dual Tables' },
                        { id: 'v5e', label: 'V5E: Integrated' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                                activeTab === tab.id 
                                    ? 'bg-white/10 text-white shadow-sm' 
                                    : 'text-white/40 hover:text-white/80 hover:bg-white/5'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            <main className="animate-in fade-in duration-700">
                {activeTab === 'v1' && <SalesViewV1 data={data} ads={adsDashboard} />}
                {activeTab === 'v3_plus' && <SalesViewV3_Enhanced data={data} ads={adsDashboard} />}
                {activeTab === 'v5' && <SalesViewV5 data={data} ads={adsDashboard} />}
                {activeTab === 'v5b' && <SalesViewV5B data={data} ads={adsDashboard} />}
                {activeTab === 'v5c' && <SalesViewV5C data={data} ads={adsDashboard} />}
                {activeTab === 'v5d' && <SalesViewV5D data={data} ads={adsDashboard} />}
                {activeTab === 'v5e' && <SalesViewV5E data={data} ads={adsDashboard} />}
            </main>
        </div>
    )
}
