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
        <div className="w-full bg-white font-mono text-[11px]">
            <div className="bg-[#171717] text-[#666666] px-6 py-2 flex items-center justify-between border-b border-[#333]">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <Terminal className="h-3 w-3 text-[#0a72ef]" />
                        <span className="font-bold tracking-widest text-[9px] uppercase">Ads_Console_v2.0</span>
                    </div>
                    <div className="h-3 w-px bg-[#333]" />
                    <div className="flex items-center gap-2">
                        <Cpu className="h-3 w-3" />
                        <span className="uppercase text-[9px]">Status: Operational</span>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    <span className="uppercase text-[9px] text-[#0a72ef]">Live_Sync_Active</span>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                    <thead>
                        <tr className="bg-[#fafafa]">
                            <th className="px-6 py-3 text-left border-b border-[#ebebeb] uppercase font-bold text-[#999999]">Node_Identifier</th>
                            <th className="px-4 py-3 text-right border-b border-[#ebebeb] uppercase font-bold text-[#999999]">Orcamento</th>
                            <th className="px-4 py-3 text-right border-b border-[#ebebeb] uppercase font-bold text-[#999999]">Gasto</th>
                            <th className="px-4 py-3 text-center border-b border-[#ebebeb] uppercase font-bold text-[#999999]">Uso</th>
                            <th className="px-4 py-3 text-right border-b border-[#ebebeb] uppercase font-bold text-[#999999]">Ads_Orders</th>
                            <th className="px-4 py-3 text-right border-b border-[#ebebeb] uppercase font-bold text-[#999999]">Total_Orders</th>
                            <th className="px-4 py-3 text-right border-b border-[#ebebeb] uppercase font-bold text-[#999999]">ACOS_WK</th>
                            <th className="px-4 py-3 text-right border-b border-[#ebebeb] uppercase font-bold text-[#999999]">TACOS_WK</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f0]">
                        {mockData.map((row) => (
                            <tr key={row.id} className="hover:bg-[#fcfcfc] transition-colors group">
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-bold text-[#171717]">{row.product}</span>
                                        <span className="text-[#999999]">[SKU: {row.sku}]</span>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-right font-bold text-[#666666]">
                                    {formatCurrency(row.budget)}
                                </td>
                                <td className="px-4 py-4 text-right font-bold text-[#171717]">
                                    {formatCurrency(row.spent)}
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <span className={cn(
                                        "px-2 py-0.5 border",
                                        row.usage > 100 ? "border-rose-200 text-rose-600 bg-rose-50" : 
                                        "border-[#0a72ef]/20 text-[#0a72ef] bg-[#0a72ef]/5"
                                    )}>
                                        {row.usage}%
                                    </span>
                                </td>
                                <td className="px-4 py-4 text-right text-[#171717] font-bold">
                                    {row.ads_orders.toString().padStart(3, '0')}
                                </td>
                                <td className="px-4 py-4 text-right text-[#171717] font-bold">
                                    {row.total_orders.toString().padStart(3, '0')}
                                </td>
                                <td className="px-4 py-4 text-right">
                                    <span className="font-bold text-[#0a72ef]">{row.acos.toFixed(1)}%</span>
                                </td>
                                <td className="px-4 py-4 text-right">
                                    <span className="font-bold text-[#de1d8d]">{row.tacos.toFixed(1)}%</span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                    <tfoot className="bg-[#171717] text-[#fff]">
                        <tr>
                            <td className="px-6 py-3 font-bold uppercase tracking-widest text-[#666666]">Sys_Totals</td>
                            <td className="px-4 py-3 text-right font-bold">{formatCurrency(15500)}</td>
                            <td className="px-4 py-3 text-right font-bold">{formatCurrency(10100.50)}</td>
                            <td className="px-4 py-3 text-center text-[#0a72ef]">65%</td>
                            <td className="px-4 py-3 text-right">287</td>
                            <td className="px-4 py-3 text-right">780</td>
                            <td className="px-4 py-3 text-right text-[#0a72ef]">15.2%</td>
                            <td className="px-4 py-3 text-right text-[#de1d8d]">6.5%</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    )
}
