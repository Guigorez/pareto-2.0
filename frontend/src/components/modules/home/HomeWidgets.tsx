'use client'

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
    DollarSign,
    TrendingUp,
    AlertTriangle,
    CheckSquare,
    Calendar,
    ArrowRight,
    ShoppingBag,
    Package
} from "lucide-react"
import { DashboardResponse, Sale, ForecastSummary, ProductPerformance } from "@/types/dashboard"
import { InventoryItem } from "@/types/inventory"
import { Task, CalendarEvent } from "@/components/modules/tasks/types"
import { cn } from "@/lib/utils"
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts"
import Link from "next/link"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

// --- Helper Functions ---
const formatCurrency = (value: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

const formatNumber = (value: number) =>
    new Intl.NumberFormat('pt-BR').format(value)

// --- Components ---

export function ExecutiveSummary({
    salesData,
    forecastData,
    inventoryData,
    tasksData
}: {
    salesData?: DashboardResponse,
    forecastData?: ForecastSummary,
    inventoryData?: InventoryItem[],
    tasksData?: Task[]
}) {
    const revenue = salesData?.kpis.total_revenue || 0
    const projectedRevenue = forecastData?.projected_revenue || 0
    const pendingTasks = tasksData?.filter(t => t.status === 'todo' || t.status === 'in_progress').length || 0
    const stockAlerts = inventoryData?.filter(i => i.quantity <= 0).length || 0

    // Revenue Progress (vs Forecast)
    const revenueProgress = projectedRevenue > 0 ? (revenue / projectedRevenue) * 100 : 0

    return (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {/* Revenue Card */}
            <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-emerald-500 shadow-sm">
                <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Faturamento (Mês)</p>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(revenue)}</h3>
                        </div>
                        <div className="p-2 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg text-emerald-600">
                            <DollarSign className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                            <span className="text-slate-500">Previsão: {formatCurrency(projectedRevenue)}</span>
                            <span className="text-emerald-600 font-medium">{Math.min(revenueProgress, 100).toFixed(0)}%</span>
                        </div>
                        <Progress value={revenueProgress} className="h-1.5" indicatorClassName="bg-emerald-500" />
                    </div>
                </CardContent>
            </Card>

            {/* Orders/Sales Card */}
            <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-blue-500 shadow-sm">
                <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Vendas</p>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{formatNumber(salesData?.kpis.total_orders || 0)}</h3>
                        </div>
                        <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-blue-600">
                            <ShoppingBag className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="flex items-center gap-2 mt-2 text-xs text-slate-500">
                        <span className="text-blue-600 font-medium">{formatCurrency(salesData?.kpis.average_ticket || 0)}</span> ticket médio
                    </div>
                </CardContent>
            </Card>

            {/* Tasks Card */}
            <Link href="/tasks">
                <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-purple-500 shadow-sm hover:shadow-md transition-shadow cursor-pointer h-full">
                    <CardContent className="p-4">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Minhas Tarefas</p>
                                <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{pendingTasks}</h3>
                            </div>
                            <div className="p-2 bg-purple-50 dark:bg-purple-900/20 rounded-lg text-purple-600">
                                <CheckSquare className="w-5 h-5" />
                            </div>
                        </div>
                        <div className="flex items-center gap-1 mt-2 text-xs text-slate-500">
                            <span className="text-purple-600 font-medium">Ver agenda completa</span>
                            <ArrowRight className="w-3 h-3" />
                        </div>
                    </CardContent>
                </Card>
            </Link>

            {/* Inventory Alerts Card */}
            <Link href="/sales/inventory">
                <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-rose-500 shadow-sm hover:shadow-md transition-shadow cursor-pointer h-full">
                    <CardContent className="p-4">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Alerta de Estoque</p>
                                <h3 className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{stockAlerts}</h3>
                            </div>
                            <div className="p-2 bg-rose-50 dark:bg-rose-900/20 rounded-lg text-rose-600">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                        </div>
                        <div className="mt-2 text-xs text-slate-500">
                            Produtos com ruptura (estoque zerado).
                        </div>
                    </CardContent>
                </Card>
            </Link>
        </div>
    )
}

export function TurnoverChart({ data }: { data: any[] }) {
    return (
        <Card className="bg-white dark:bg-slate-900 shadow-sm flex flex-col">
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-500" />
                    Receita Diária
                </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 min-h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data}>
                        <defs>
                            <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.1} />
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis
                            dataKey="date"
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(val) => {
                                const d = new Date(val);
                                return `${d.getDate()}/${d.getMonth() + 1}`
                            }}
                        />
                        <YAxis
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(val) => `R$${val / 1000}k`}
                        />
                        <Tooltip
                            formatter={(value: any) => formatCurrency(value)}
                            labelFormatter={(label) => new Date(label).toLocaleDateString()}
                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        />
                        <Area
                            type="monotone"
                            dataKey="value"
                            stroke="#10b981"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorRevenue)"
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </CardContent>
        </Card>
    )
}

export function MyAgenda({ tasks, events }: { tasks: Task[], events: CalendarEvent[] }) {
    const today = new Date().toISOString().split('T')[0]

    const todaysEvents = events.filter(e => e.startDate.startsWith(today))
    const urgentTasks = tasks
        .filter(t => (t.status === 'todo' || t.status === 'in_progress'))
        .slice(0, 5)

    return (
        <Card className="bg-white dark:bg-slate-900 shadow-sm h-full flex flex-col">
            <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center">
                    <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-blue-500" />
                        Minha Agenda (Hoje)
                    </CardTitle>
                    <Link href="/tasks">
                        <Button variant="ghost" size="sm" className="h-6 text-xs">Ver tudo</Button>
                    </Link>
                </div>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
                <div className="p-4 space-y-4">
                    {/* Events Section */}
                    {todaysEvents.length > 0 && (
                        <div className="space-y-2">
                            <h4 className="text-xs font-semibold text-slate-400 uppercase">Eventos</h4>
                            {todaysEvents.map(event => (
                                <div key={event.id} className="flex gap-3 items-start p-2 rounded-lg bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30">
                                    <div className="bg-white dark:bg-slate-800 px-2 py-1 rounded text-xs font-bold text-slate-600 dark:text-slate-300 shadow-sm">
                                        {event.startDate.split('T')[1].substring(0, 5)}
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{event.title}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Tasks Section */}
                    <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-slate-400 uppercase">Tarefas Prioritárias</h4>
                        {urgentTasks.length === 0 ? (
                            <p className="text-sm text-slate-500 italic">Nenhuma tarefa pendente.</p>
                        ) : (
                            urgentTasks.map(task => (
                                <div key={task.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg transition-colors group">
                                    <div className={cn(
                                        "w-2 h-2 rounded-full flex-shrink-0",
                                        task.priority === 'high' ? 'bg-rose-500' :
                                            task.priority === 'medium' ? 'bg-yellow-500' : 'bg-slate-300'
                                    )} />
                                    <div className="flex-1 min-w-0">
                                        <p className={cn(
                                            "text-sm font-medium truncate decoration-slate-400",
                                            task.status === 'done' && "line-through text-slate-400"
                                        )}>
                                            {task.title}
                                        </p>
                                        <div className="flex items-center gap-2 text-xs text-slate-500">
                                            <Badge variant="secondary" className="px-1 py-0 h-4 text-[10px]">{task.project}</Badge>
                                            {task.dueDate && <span>Vence: {new Date(task.dueDate).toLocaleDateString()}</span>}
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}

export function TopProductsWidget({ products }: { products: ProductPerformance[] }) {
    return (
        <Card className="bg-white dark:bg-slate-900 shadow-sm h-full flex flex-col">
            <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center">
                    <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Package className="w-4 h-4 text-purple-500" />
                        Top Produtos (Receita)
                    </CardTitle>
                    <Link href="/sales">
                        <Button variant="ghost" size="sm" className="h-6 text-xs">Ver ranking</Button>
                    </Link>
                </div>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {products.slice(0, 5).map((product, i) => (
                        <div key={i} className="p-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                            <div className="flex items-center gap-3 overflow-hidden">
                                <div className="flex-shrink-0 w-6 h-6 bg-slate-100 dark:bg-slate-800 rounded flex items-center justify-center text-xs font-bold text-slate-500">
                                    {i + 1}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate pr-4" title={product.product_name}>
                                        {product.product_name}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {product.orders_count} pedidos • {product.items_sold} unids
                                    </p>
                                </div>
                            </div>
                            <div className="text-right flex-shrink-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    {formatCurrency(product.total_revenue)}
                                </p>
                                <p className="text-xs font-medium text-emerald-600">
                                    {product.margin_percent.toFixed(1)}% Margem
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}
