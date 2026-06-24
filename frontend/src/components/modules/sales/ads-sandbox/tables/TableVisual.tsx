'use client'

import { 
    TrendingUp, 
    TrendingDown,
    Activity,
    Target,
    Zap,
    Search
} from 'lucide-react'
import { cn } from '@/lib/utils'

const mockData = [
    {
        id: '1',
        sku: 'PARETO-001',
        product: 'Premium Wireless Headphones',
        budget: 5000.00,
        spent: 4250.50,
        usage: 85,
        ads_orders: 142,
        total_orders: 450,
        acos: 12.5,
        tacos: 4.2
    },
    {
        id: '2',
        sku: 'PARETO-042',
        product: 'Ergonomic Mechanical Keyboard',
        budget: 2500.00,
        spent: 2650.00,
        usage: 106,
        ads_orders: 89,
        total_orders: 210,
        acos: 18.2,
        tacos: 8.5
    },
    {
        id: '3',
        sku: 'PARETO-108',
        product: 'Ultra-Wide Gaming Monitor',
        budget: 8000.00,
        spent: 3200.00,
        usage: 40,
        ads_orders: 56,
        total_orders: 120,
        acos: 14.8,
        tacos: 6.9
    }
]

const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

export function TableVisual() {
    return (
        <div className="w-full bg-transparent font-sans">
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead>
                        <tr>
                            <th className="px-8 py-5 text-left text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Narrative / SKU</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Orcamento</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Gasto</th>
                            <th className="px-4 py-5 text-center text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Uso</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Ads</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Total</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-white/40">ACOS</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-white/40">TACOS</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {mockData.map((row) => (
                            <tr key={row.id} className="group transition-all hover:bg-white/5">
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-4">
                                        <div className={cn(
                                            "h-10 w-10 rounded-xl flex items-center justify-center shadow-sm border",
                                            row.usage > 100 ? "bg-[#f43f5e]/10 border-[#f43f5e]/20" : "bg-white/5 border-white/10"
                                        )}>
                                            <Activity className={cn("h-5 w-5", row.usage > 100 ? "text-[#f43f5e]" : "text-[#0070f3]")} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-black text-[#ededed]">{row.product}</span>
                                            <span className="text-[10px] font-mono text-white/40 tracking-tighter">{row.sku}</span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <span className="text-xs font-mono tabular-nums font-bold text-white/60">{formatCurrency(row.budget)}</span>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <span className="text-xs font-mono tabular-nums font-black text-[#ededed]">{formatCurrency(row.spent)}</span>
                                </td>
                                <td className="px-4 py-6">
                                    <div className="flex flex-col items-center gap-1.5">
                                        <div className="w-16 h-1 bg-white/10 rounded-full overflow-hidden">
                                            <div 
                                                className={cn("h-full transition-all", row.usage > 100 ? "bg-[#f43f5e]" : "bg-[#0070f3]")}
                                                style={{ width: `${Math.min(row.usage, 100)}%` }}
                                            />
                                        </div>
                                        <span className={cn("text-[10px] font-mono tabular-nums font-black", row.usage > 100 ? "text-[#f43f5e]" : "text-white/60")}>
                                            {row.usage}%
                                        </span>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <div className="flex flex-col items-end">
                                        <span className="text-xs font-mono tabular-nums font-black text-[#ededed]">{row.ads_orders}</span>
                                        <span className="text-[9px] font-bold text-white/30 uppercase">Orders</span>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <span className="text-xs font-mono tabular-nums font-black text-[#ededed]">{row.total_orders}</span>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0070f3]/10 border border-[#0070f3]/20">
                                        <Target className="h-3 w-3 text-[#0070f3]" />
                                        <span className="text-xs font-mono tabular-nums font-black text-[#0070f3]">{row.acos}%</span>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#de1d8d]/10 border border-[#de1d8d]/20">
                                        <Zap className="h-3 w-3 text-[#de1d8d]" />
                                        <span className="text-xs font-mono tabular-nums font-black text-[#de1d8d]">{row.tacos}%</span>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
