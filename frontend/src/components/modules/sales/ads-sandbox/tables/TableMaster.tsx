'use client'

import { 
    ChevronDown, 
    MoreHorizontal, 
    ArrowUpRight, 
    ArrowDownRight,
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

export function TableMaster() {
    return (
        <div className="w-full bg-[#0a0a0a] font-sans">
            {/* Table Controls - The Command Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-3">
                    {/* Weekly Date Selector */}
                    <div className="flex items-center bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-[#ededed] cursor-pointer hover:bg-white/10 transition-colors">
                        <span className="text-white/40 mr-2">📅</span>
                        <span>18 Jun - 24 Jun</span>
                        <ChevronDown className="h-3 w-3 ml-2 text-white/40" />
                    </div>

                    <div className="h-4 w-px bg-white/10 hidden sm:block" />

                    {/* Search */}
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40 group-focus-within:text-[#0070f3] transition-colors" />
                        <input 
                            type="text" 
                            placeholder="Buscar SKU ou Marketplace..."
                            className="pl-9 pr-4 py-1.5 bg-black border border-white/10 rounded-lg text-xs font-medium w-[240px] text-[#ededed] placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-[#0070f3] transition-all"
                        />
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#f43f5e] hover:bg-[#f43f5e]/10 rounded-md transition-colors">
                        Excluir
                    </button>
                    <button className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white/70 hover:text-white hover:bg-white/10 rounded-md transition-colors">
                        Exportar Excel
                    </button>
                    <button className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest bg-white text-black rounded-md hover:bg-white/90 transition-colors">
                        Novo Planejamento
                    </button>
                </div>
            </div>

            {/* Table Core */}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                    <thead>
                        <tr className="bg-[#050505]">
                            <th className="px-6 py-4 text-left text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Produto / SKU</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Orcamento</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Gasto</th>
                            <th className="px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Uso</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Ads</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Total</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">ACOS Semana</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">TACOS Semana</th>
                            <th className="px-6 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 border-b border-white/[0.08]">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {mockData.map((row) => (
                            <tr key={row.id} className="group hover:bg-white/5 transition-colors">
                                <td className="px-6 py-4 border-b border-white/[0.08]">
                                    <div className="flex flex-col gap-0.5">
                                        <span className="text-xs font-bold text-[#ededed]">{row.product}</span>
                                        <span className="text-[10px] font-mono text-white/40 tracking-wider">{row.sku}</span>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-white/[0.08]">
                                    <span className="text-xs font-mono font-bold tabular-nums text-white/60">{formatCurrency(row.budget)}</span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-white/[0.08]">
                                    <span className="text-xs font-mono font-bold tabular-nums text-[#ededed]">{formatCurrency(row.spent)}</span>
                                </td>
                                <td className="px-4 py-4 text-center border-b border-white/[0.08]">
                                    <span className={cn(
                                        "inline-flex px-2 py-0.5 rounded-full text-[10px] font-mono font-black tabular-nums tracking-tight",
                                        row.usage > 100 ? "bg-[#f43f5e]/10 text-[#f43f5e]" : 
                                        row.usage > 80 ? "bg-[#f5a623]/10 text-[#f5a623]" : 
                                        "bg-[#4ade80]/10 text-[#4ade80]"
                                    )}>
                                        {row.usage}%
                                    </span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-white/[0.08]">
                                    <span className="text-xs font-mono font-bold tabular-nums text-[#ededed]">{row.ads_orders}</span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-white/[0.08]">
                                    <span className="text-xs font-mono font-bold tabular-nums text-[#ededed]">{row.total_orders}</span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-white/[0.08]">
                                    <div className="flex items-center justify-end gap-1.5">
                                        <span className="text-xs font-mono font-black tabular-nums text-[#0070f3]">{row.acos}%</span>
                                        {row.acos > 15 ? <ArrowUpRight className="h-3 w-3 text-[#f43f5e]" /> : <ArrowDownRight className="h-3 w-3 text-[#4ade80]" />}
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-white/[0.08]">
                                    <div className="flex items-center justify-end gap-1.5">
                                        <span className="text-xs font-mono font-black tabular-nums text-[#de1d8d]">{row.tacos}%</span>
                                        {row.tacos > 7 ? <ArrowUpRight className="h-3 w-3 text-[#f43f5e]" /> : <ArrowDownRight className="h-3 w-3 text-[#4ade80]" />}
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-right border-b border-white/[0.08]">
                                    <button className="p-1.5 hover:bg-white/10 rounded-md transition-colors">
                                        <MoreHorizontal className="h-4 w-4 text-white/40" />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="bg-[#050505]">
                            <td className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-[#ededed]">Totals</td>
                            <td className="px-4 py-4 text-right text-xs font-mono tabular-nums font-black text-white/60">{formatCurrency(15500)}</td>
                            <td className="px-4 py-4 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">{formatCurrency(10100.50)}</td>
                            <td className="px-4 py-4 text-center text-xs font-mono tabular-nums font-black text-[#ededed]">65%</td>
                            <td className="px-4 py-4 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">287</td>
                            <td className="px-4 py-4 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">780</td>
                            <td className="px-4 py-4 text-right text-xs font-mono tabular-nums font-black text-[#0070f3]">15.2%</td>
                            <td className="px-4 py-4 text-right text-xs font-mono tabular-nums font-black text-[#de1d8d]">6.5%</td>
                            <td className="px-6 py-4"></td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    )
}
