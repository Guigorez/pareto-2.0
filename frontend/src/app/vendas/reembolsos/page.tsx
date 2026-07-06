'use client'

import { RefundsKPICards } from "@/components/modules/refunds/RefundsKPICards"
import { RefundsTable } from "@/components/modules/refunds/RefundsTable"
import { RefundsReasonChart } from "@/components/modules/refunds/RefundsReasonChart"
import { RefundsInsight } from "@/components/modules/refunds/RefundsInsight"
import { CreateRefundModal } from "@/components/modules/refunds/CreateRefundModal"
import { useRefunds, useRefundStats } from "@/hooks/use-refunds"
import { RefundsOffenders } from "@/components/modules/refunds/RefundsOffenders"
import { Loader2 } from "lucide-react"

// Prepare chart data from refunds list
const getReasonStats = (refunds: any[]) => {
    if (!refunds || refunds.length === 0) return []

    const reasonCounts: Record<string, number> = {}
    refunds.forEach(r => {
        reasonCounts[r.reason] = (reasonCounts[r.reason] || 0) + 1
    })

    const total = refunds.length
    return Object.entries(reasonCounts).map(([reason, count]) => ({
        reason,
        count,
        percentage: Math.round((count / total) * 100)
    })).sort((a, b) => b.count - a.count)
}

export default function RefundsPage() {
    const { data: refunds, isLoading: isLoadingList } = useRefunds()
    const { data: stats, isLoading: isLoadingStats } = useRefundStats()

    const isLoading = isLoadingList || isLoadingStats

    // Fallback data while loading or if data is missing
    const safeStats = stats || {
        volume: 0,
        volume_trend: 0,
        requests_count: 0,
        pending_count: 0,
        average_ticket: 0
    }

    const reasonsData = getReasonStats(refunds || [])

    if (isLoading) {
        return (
            <div className="h-[calc(100vh-100px)] flex flex-col items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-blue-600 mb-4" />
                <p className="text-slate-500 text-sm">Carregando dados de reembolsos...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6 pt-2 pb-6 animate-in fade-in duration-500">
            {/* Header Action */}
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Reembolsos</h2>
                    <p className="text-muted-foreground text-sm">Gestão de devoluções e estornos.</p>
                </div>
                <CreateRefundModal />
            </div>

            {/* KPIs */}
            <RefundsKPICards metrics={{
                volume: safeStats.volume,
                volumeTrend: safeStats.volume_trend,
                requests: safeStats.requests_count,
                pending: safeStats.pending_count,
                ticket: safeStats.average_ticket
            }} />

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Charts & Insights (1/3) */}
                <div className="space-y-6 lg:col-span-1">
                    <RefundsOffenders />

                    {reasonsData.length > 0 ? (
                        <RefundsReasonChart data={reasonsData} />
                    ) : (
                        <div className="h-[200px] border rounded-xl flex items-center justify-center text-slate-400 text-sm bg-slate-50">
                            Sem dados suficientes para gráfico
                        </div>
                    )}

                    <div className="space-y-4">
                        <RefundsInsight
                            type="info"
                            title="Sistema de Reembolsos"
                            description="Use o botão 'Nova Solicitação' para registrar devoluções manualmente. Os KPIs atualizam automaticamente."
                        />
                    </div>
                </div>

                {/* Right Column: Table (2/3) */}
                <div className="lg:col-span-2 h-full">
                    {refunds && refunds.length > 0 ? (
                        <RefundsTable data={refunds.map((r: any) => ({
                            id: r.id.toString(),
                            date: new Date(r.request_date).toLocaleDateString('pt-BR'),
                            client: r.customer_name,
                            reason: r.reason,
                            status: r.status,
                            value: r.amount
                        }))} />
                    ) : (
                        <div className="h-[300px] border rounded-xl flex flex-col items-center justify-center text-slate-400 bg-slate-50">
                            <p className="mb-2">Nenhuma solicitação encontrada.</p>
                            <CreateRefundModal />
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
