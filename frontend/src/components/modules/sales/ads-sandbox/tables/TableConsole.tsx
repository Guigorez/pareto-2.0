'use client'

import { 
    Terminal, 
    Cpu, 
    Database,
    Shield,
    HardDrive,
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

export function TableConsole() {
    return (
        <div className="w-full bg-transparent font-mono tabular-nums text-[11px]">
            {/* Minimalist Inline Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-4">
                    {/* Inline Date Selector */}
                    <button className="flex items-center gap-2 text-[#ededed] hover:text-[#0070f3] transition-colors">
                        <span className="text-[#0070f3]">~</span>
                        <span className="font-bold underline decoration-white/20 underline-offset-4">18 Jun - 24 Jun</span>
                    </button>
                    <span className="text-white/20">|</span>
                    <span className="text-white/40 uppercase tracking-widest text-[9px]">Live_Sync_Active</span>
                </div>

                <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest">
                    <button className="text-[#f43f5e] hover:text-red-400 transition-colors">
                        [Excluir]
                    </button>
                    <button className="text-white/50 hover:text-white transition-colors">
                        [Exportar_Excel]
                    </button>
                    <button className="text-[#0070f3] hover:text-blue-400 transition-colors">
                        [Novo_Planejamento]
                    </button>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                    <thead>
                        <tr className="bg-black">
                            <th className="px-6 py-3 text-left border-b border-white/5 uppercase font-bold text-white/30">Node_Identifier</th>
                            <th className="px-4 py-3 text-right border-b border-white/5 uppercase font-bold text-white/30">Orcamento</th>
                            <th className="px-4 py-3 text-right border-b border-white/5 uppercase font-bold text-white/30">Gasto</th>
                            <th className="px-4 py-3 text-center border-b border-white/5 uppercase font-bold text-white/30">Uso</th>
                            <th className="px-4 py-3 text-right border-b border-white/5 uppercase font-bold text-white/30">Ads_Orders</th>
                            <th className="px-4 py-3 text-right border-b border-white/5 uppercase font-bold text-white/30">Total_Orders</th>
                            <th className="px-4 py-3 text-right border-b border-white/5 uppercase font-bold text-white/30">ACOS_WK</th>
                            <th className="px-4 py-3 text-right border-b border-white/5 uppercase font-bold text-white/30">TACOS_WK</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {mockData.map((row) => (
                            <tr key={row.id} className="hover:bg-white/5 transition-colors group">
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-bold text-[#ededed]">{row.product}</span>
                                        <span className="text-white/40">[SKU: {row.sku}]</span>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-right font-bold text-white/50">
                                    {formatCurrency(row.budget)}
                                </td>
                                <td className="px-4 py-4 text-right font-bold text-[#ededed]">
                                    {formatCurrency(row.spent)}
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <span className={cn(
                                        "px-2 py-0.5 border",
                                        row.usage > 100 ? "border-[#f43f5e]/20 text-[#f43f5e] bg-[#f43f5e]/10" : 
                                        "border-[#4ade80]/20 text-[#4ade80] bg-[#4ade80]/10"
                                    )}>
                                        {row.usage}%
                                    </span>
                                </td>
                                <td className="px-4 py-4 text-right text-[#ededed] font-bold">
                                    {row.ads_orders.toString().padStart(3, '0')}
                                </td>
                                <td className="px-4 py-4 text-right text-[#ededed] font-bold">
                                    {row.total_orders.toString().padStart(3, '0')}
                                </td>
                                <td className="px-4 py-4 text-right">
                                    <span className="font-bold text-[#0070f3]">{row.acos.toFixed(1)}%</span>
                                </td>
                                <td className="px-4 py-4 text-right">
                                    <span className="font-bold text-[#f5a623]">{row.tacos.toFixed(1)}%</span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot className="bg-[#050505] text-[#ededed]">
                        <tr>
                            <td className="px-6 py-3 font-bold uppercase tracking-widest text-white/50 border-t border-white/[0.08]">Sys_Totals</td>
                            <td className="px-4 py-3 text-right font-bold border-t border-white/[0.08]">{formatCurrency(15500)}</td>
                            <td className="px-4 py-3 text-right font-bold border-t border-white/[0.08]">{formatCurrency(10100.50)}</td>
                            <td className="px-4 py-3 text-center text-[#4ade80] border-t border-white/[0.08]">65%</td>
                            <td className="px-4 py-3 text-right border-t border-white/[0.08]">287</td>
                            <td className="px-4 py-3 text-right border-t border-white/[0.08]">780</td>
                            <td className="px-4 py-3 text-right text-[#0070f3] border-t border-white/[0.08]">15.2%</td>
                            <td className="px-4 py-3 text-right text-[#f5a623] border-t border-white/[0.08]">6.5%</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    )
}
