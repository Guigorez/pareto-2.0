import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DashboardKPIs } from "@/types/dashboard"
import { DollarSign, ShoppingCart, TrendingUp, CreditCard, Percent } from "lucide-react"

interface KPICardsProps {
    data: DashboardKPIs
}

export function KPICards({ data }: KPICardsProps) {
    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    return (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {/* Receita Total */}
            <Card className="border border-slate-100 dark:border-border shadow-none py-6">
                <CardContent className="flex flex-col items-center justify-center p-0 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] mb-1">Receita Total</p>
                    <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-500">{formatCurrency(data.total_revenue)}</div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.05em] pt-1">Faturamento Período</p>
                </CardContent>
            </Card>

            {/* Pedidos */}
            <Card className="border border-slate-100 dark:border-border shadow-none py-6">
                <CardContent className="flex flex-col items-center justify-center p-0 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] mb-1">Pedidos</p>
                    <div className="text-2xl font-bold text-slate-800 dark:text-slate-100">{data.total_orders}</div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.05em] pt-1">Confirmados</p>
                </CardContent>
            </Card>

            {/* Ticket Médio */}
            <Card className="border border-slate-100 dark:border-border shadow-none py-6">
                <CardContent className="flex flex-col items-center justify-center p-0 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] mb-1">Ticket Médio</p>
                    <div className="text-2xl font-bold text-slate-800 dark:text-slate-100">{formatCurrency(data.average_ticket)}</div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.05em] pt-1">Por Venda</p>
                </CardContent>
            </Card>

            {/* Custo Médio */}
            <Card className="border border-slate-100 dark:border-border shadow-none py-6">
                <CardContent className="flex flex-col items-center justify-center p-0 space-y-1">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] mb-1">Custo Médio</p>
                    <div className="text-2xl font-bold text-rose-500 dark:text-rose-400">{formatCurrency(data.average_cost)}</div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.05em] pt-1">Por Item</p>
                </CardContent>
            </Card>

            {/* Margem */}
            <Card className="bg-emerald-600 border-none shadow-none py-6">
                <CardContent className="flex flex-col items-center justify-center p-0 space-y-1 text-white">
                    <p className="text-[10px] font-bold text-white/70 uppercase tracking-[0.15em] mb-1">Margem Est.</p>
                    <div className="text-2xl font-bold">{data.gross_margin_percent}%</div>
                    <p className="text-[10px] font-bold text-white/80 uppercase tracking-[0.05em] pt-1">Retorno Líquido</p>
                </CardContent>
            </Card>
        </div>
    )
}
