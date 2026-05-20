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
        <div className="w-full bg-white font-sans">
            <div className="px-8 py-6 border-b border-[#f0f0f0] flex items-center justify-between">
                <div className="space-y-1">
                    <h3 className="text-sm font-black uppercase tracking-widest text-[#171717]">Operational Performance</h3>
                    <p className="text-[11px] text-[#999999]">Real-time efficiency tracking across the weekly grid.</p>
                </div>
                <div className="relative group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#999999]" />
                    <input 
                        type="text" 
                        placeholder="Quick search..."
                        className="pl-9 pr-4 py-1.5 bg-[#fafafa] border border-[#ebebeb] rounded-full text-xs font-medium w-[200px] focus:ring-1 focus:ring-[#0a72ef] transition-all"
                    />
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead>
                        <tr>
                            <th className="px-8 py-5 text-left text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">Narrative / SKU</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">Orcamento</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">Gasto</th>
                            <th className="px-4 py-5 text-center text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">Uso</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">Ads</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">Total</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">ACOS</th>
                            <th className="px-4 py-5 text-right text-[9px] font-black uppercase tracking-[0.3em] text-[#666666]">TACOS</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f5f5f5]">
                        {mockData.map((row) => (
                            <tr key={row.id} className="group transition-all hover:bg-[#fafafa]">
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-4">
                                        <div className={cn(
                                            "h-10 w-10 rounded-xl flex items-center justify-center shadow-sm border border-[#ebebeb]",
                                            row.usage > 100 ? "bg-rose-50" : "bg-[#fafafa]"
                                        )}>
                                            <Activity className={cn("h-5 w-5", row.usage > 100 ? "text-rose-500" : "text-[#0a72ef]")} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-xs font-black text-[#171717]">{row.product}</span>
                                            <span className="text-[10px] font-bold text-[#999999] tracking-tighter">{row.sku}</span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <span className="text-xs font-bold text-[#666666]">{formatCurrency(row.budget)}</span>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <span className="text-xs font-black text-[#171717]">{formatCurrency(row.spent)}</span>
                                </td>
                                <td className="px-4 py-6">
                                    <div className="flex flex-col items-center gap-1.5">
                                        <div className="w-16 h-1 bg-[#ebebeb] rounded-full overflow-hidden">
                                            <div 
                                                className={cn("h-full transition-all", row.usage > 100 ? "bg-rose-500" : "bg-[#0a72ef]")}
                                                style={{ width: `${Math.min(row.usage, 100)}%` }}
                                            />
                                        </div>
                                        <span className={cn("text-[10px] font-black", row.usage > 100 ? "text-rose-600" : "text-[#666666]")}>
                                            {row.usage}%
                                        </span>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <div className="flex flex-col items-end">
                                        <span className="text-xs font-black text-[#171717]">{row.ads_orders}</span>
                                        <span className="text-[9px] font-bold text-[#999999] uppercase">Orders</span>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <span className="text-xs font-black text-[#171717]">{row.total_orders}</span>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0a72ef]/5 border border-[#0a72ef]/10">
                                        <Target className="h-3 w-3 text-[#0a72ef]" />
                                        <span className="text-xs font-black text-[#0a72ef]">{row.acos}%</span>
                                    </div>
                                </td>
                                <td className="px-4 py-6 text-right">
                                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#de1d8d]/5 border border-[#de1d8d]/10">
                                        <Zap className="h-3 w-3 text-[#de1d8d]" />
                                        <span className="text-xs font-black text-[#de1d8d]">{row.tacos}%</span>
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
