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
        <div className="w-full bg-white font-sans">
            {/* Table Controls */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#f0f0f0]">
                <div className="relative group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#999999] group-focus-within:text-[#0a72ef] transition-colors" />
                    <input 
                        type="text" 
                        placeholder="Search product, SKU or marketplace..."
                        className="pl-9 pr-4 py-2 bg-[#fafafa] border-none rounded-lg text-xs font-medium w-[300px] focus:ring-1 focus:ring-[#0a72ef] transition-all"
                    />
                </div>
                <div className="flex items-center gap-2">
                    <button className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#666666] hover:bg-[#fafafa] rounded-md transition-colors">
                        Filters
                    </button>
                    <button className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest bg-[#171717] text-white rounded-md hover:bg-black transition-colors">
                        Export
                    </button>
                </div>
            </div>

            {/* Table Core */}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                    <thead>
                        <tr className="bg-[#fafafa]">
                            <th className="px-6 py-4 text-left text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Produto / SKU</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Orcamento</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Gasto</th>
                            <th className="px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Uso</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Ads</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Total</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">ACOS Semana</th>
                            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">TACOS Semana</th>
                            <th className="px-6 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {mockData.map((row) => (
                            <tr key={row.id} className="group hover:bg-[#fafafa] transition-colors">
                                <td className="px-6 py-4 border-b border-[#f0f0f0]">
                                    <div className="flex flex-col gap-0.5">
                                        <span className="text-xs font-bold text-[#171717]">{row.product}</span>
                                        <span className="text-[10px] font-medium text-[#999999] tracking-wider">{row.sku}</span>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                                    <span className="text-xs font-bold text-[#666666]">{formatCurrency(row.budget)}</span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                                    <span className="text-xs font-bold text-[#171717]">{formatCurrency(row.spent)}</span>
                                </td>
                                <td className="px-4 py-4 text-center border-b border-[#f0f0f0]">
                                    <span className={cn(
                                        "inline-flex px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight",
                                        row.usage > 100 ? "bg-rose-50 text-rose-600" : 
                                        row.usage > 80 ? "bg-amber-50 text-amber-600" : 
                                        "bg-emerald-50 text-emerald-600"
                                    )}>
                                        {row.usage}%
                                    </span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                                    <span className="text-xs font-bold text-[#171717]">{row.ads_orders}</span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                                    <span className="text-xs font-bold text-[#171717]">{row.total_orders}</span>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                                    <div className="flex items-center justify-end gap-1.5">
                                        <span className="text-xs font-black text-[#0a72ef]">{row.acos}%</span>
                                        {row.acos > 15 ? <ArrowUpRight className="h-3 w-3 text-rose-500" /> : <ArrowDownRight className="h-3 w-3 text-emerald-500" />}
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                                    <div className="flex items-center justify-end gap-1.5">
                                        <span className="text-xs font-black text-[#de1d8d]">{row.tacos}%</span>
                                        {row.tacos > 7 ? <ArrowUpRight className="h-3 w-3 text-rose-500" /> : <ArrowDownRight className="h-3 w-3 text-emerald-500" />}
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-right border-b border-[#f0f0f0]">
                                    <button className="p-1.5 hover:bg-white rounded-md transition-shadow">
                                        <MoreHorizontal className="h-4 w-4 text-[#999999]" />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="bg-[#fafafa]">
                            <td className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-[#171717]">Totals</td>
                            <td className="px-4 py-4 text-right text-xs font-black text-[#666666]">{formatCurrency(15500)}</td>
                            <td className="px-4 py-4 text-right text-xs font-black text-[#171717]">{formatCurrency(10100.50)}</td>
                            <td className="px-4 py-4 text-center text-xs font-black text-[#171717]">65%</td>
                            <td className="px-4 py-4 text-right text-xs font-black text-[#171717]">287</td>
                            <td className="px-4 py-4 text-right text-xs font-black text-[#171717]">780</td>
                            <td className="px-4 py-4 text-right text-xs font-black text-[#0a72ef]">15.2%</td>
                            <td className="px-4 py-4 text-right text-xs font-black text-[#de1d8d]">6.5%</td>
                            <td className="px-6 py-4"></td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    )
}
