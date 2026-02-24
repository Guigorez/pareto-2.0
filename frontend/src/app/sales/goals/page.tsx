'use client'

import { useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Calendar, Plus, Edit2, Search, Trash2, Target, DollarSign } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Progress } from "@/components/ui/progress"
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useQueryClient, useMutation } from "@tanstack/react-query"
import { useGoalCycles, deleteGoal, useGoalProgress } from "@/hooks/use-sales"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, ReferenceLine } from 'recharts'

function CommandCenter({ period }: { period: string }) {
    const { data: progressData, isLoading } = useGoalProgress(period)

    if (isLoading) return <div className="p-10 text-center animate-pulse">Carregando Command Center...</div>
    if (!progressData) return null

    const {
        total_target_volume, total_sold_volume, total_target_revenue,
        total_actual_revenue, progress_pct, days_remaining, products, period_evolution
    } = progressData

    const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    const isSuccess = progress_pct >= 100

    return (
        <div className="space-y-6 w-full">
            {/* Hero Card */}
            <Card className="bg-slate-900 text-white border-none shadow-xl overflow-hidden relative">
                <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl -mr-10 -mt-10" />
                <CardContent className="p-8 relative z-10 flex flex-col md:flex-row items-center gap-8">
                    {/* Gauge/Progress */}
                    <div className="relative w-36 h-36 flex-shrink-0 flex items-center justify-center">
                        <svg className="w-full h-full transform -rotate-90">
                            <circle cx="72" cy="72" r="64" fill="none" stroke="currentColor" strokeWidth="12" className="text-slate-800" />
                            <circle
                                cx="72" cy="72" r="64" fill="none" stroke="currentColor" strokeWidth="12"
                                className={isSuccess ? "text-emerald-500" : "text-blue-500"}
                                strokeDasharray="402"
                                strokeDashoffset={402 - (402 * Math.min(progress_pct, 100)) / 100}
                                strokeLinecap="round"
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-3xl font-bold">{progress_pct}%</span>
                            <span className="text-[10px] text-slate-400 uppercase tracking-widest">Atingido</span>
                        </div>
                    </div>

                    {/* Main Stats */}
                    <div className="flex-1 space-y-4">
                        <div className="flex items-center gap-3">
                            <h2 className="text-3xl font-bold tracking-tight capitalize">
                                {new Date(progressData.year, progressData.month - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                            </h2>
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">MÊS DE FOCO</Badge>
                        </div>
                        <div className="flex flex-wrap gap-8">
                            <div>
                                <p className="text-sm font-medium text-slate-400 uppercase">Volume Vendido</p>
                                <div className="text-2xl font-bold mt-1">
                                    {total_sold_volume} <span className="text-slate-500 font-normal text-lg">/ {total_target_volume} un</span>
                                </div>
                            </div>
                            <div>
                                <p className="text-sm font-medium text-slate-400 uppercase">Faturamento</p>
                                <div className="text-2xl font-bold mt-1">
                                    {formatter.format(total_actual_revenue)} <span className="text-slate-500 font-normal text-lg">/ {formatter.format(total_target_revenue)}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Time remaining */}
                    <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50 flex flex-col items-center justify-center min-w-[140px] shadow-inner">
                        <Calendar className="h-6 w-6 text-slate-400 mb-2" />
                        <span className="text-2xl font-bold">{days_remaining}</span>
                        <span className="text-xs text-slate-400 uppercase tracking-wider text-center">Dias Restantes</span>
                    </div>
                </CardContent>
            </Card>

            {/* KPI Cards */}
            <div className="grid gap-6 md:grid-cols-3">
                <Card className="shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider">
                            Receita Real
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-slate-900">
                            {formatter.format(total_actual_revenue)}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 flex items-center">
                            Projeção total: {formatter.format(total_target_revenue)}
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider">
                            Ticket Médio
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-slate-900">
                            {total_sold_volume > 0 ? formatter.format(total_actual_revenue / total_sold_volume) : 'R$ 0,00'}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Baseado nas vendas reais
                        </p>
                    </CardContent>
                </Card>

                <Card className="shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider">
                            Volume Atingido
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-slate-900">
                            {total_sold_volume} un
                        </div>
                        <Progress value={Math.min(progress_pct, 100)} className="h-2 mt-2" />
                    </CardContent>
                </Card>
            </div>

            {/* Middle Section: Chart and Top Products */}
            <div className="grid gap-6 xl:grid-cols-3">

                {/* Evolution Chart */}
                <Card className="xl:col-span-2 shadow-sm">
                    <CardHeader>
                        <CardTitle>Evolução por Período</CardTitle>
                        <CardDescription>Volume de vendas acumulado pelo tempo</CardDescription>
                    </CardHeader>
                    <CardContent className="h-[300px] w-full pt-4">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={period_evolution} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                <XAxis dataKey="label" stroke="#64748b" fontSize={12} tickMargin={10} />
                                <YAxis stroke="#64748b" fontSize={12} tickFormatter={(value) => `${value} un`} />
                                <RechartsTooltip
                                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                    formatter={(value: any) => [`${value} unidades`, 'Acumulado']}
                                />
                                <ReferenceLine y={total_target_volume} label={{ position: 'top', value: 'Meta' }} stroke="#94a3b8" strokeDasharray="3 3" />
                                <Area type="monotone" dataKey="cumulative_sold" stroke="#2563eb" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Product Breakdown Table */}
                <Card className="shadow-sm overflow-hidden flex flex-col">
                    <CardHeader>
                        <CardTitle>Produtos Atrás da Meta</CardTitle>
                        <CardDescription>Acompanhamento individualizado</CardDescription>
                    </CardHeader>
                    <div className="flex-1 overflow-auto px-6 pb-6 lg:max-h-[300px]">
                        <div className="space-y-6">
                            {products.map((p: any) => (
                                <div key={p.product_code} className="space-y-2">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="font-semibold text-slate-900 truncate pr-4">{p.product_name}</span>
                                        <span className="font-medium whitespace-nowrap">{p.sold_volume} / {p.target_volume}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Progress
                                            value={Math.min(p.progress_pct, 100)}
                                            className="h-2 flex-1"
                                            indicatorClassName={
                                                p.progress_pct >= 100 ? 'bg-emerald-500' :
                                                    p.progress_pct >= 70 ? 'bg-amber-500' : 'bg-red-500'
                                            }
                                        />
                                        <span className={`text-xs font-bold w-9 text-right ${p.progress_pct >= 100 ? 'text-emerald-600' : p.progress_pct >= 70 ? 'text-amber-500' : 'text-red-500'}`}>
                                            {p.progress_pct}%
                                        </span>
                                    </div>
                                </div>
                            ))}
                            {products.length === 0 && (
                                <div className="text-center text-slate-500 py-4">Nenhum produto com meta configurada.</div>
                            )}
                        </div>
                    </div>
                </Card>
            </div>
        </div>
    )
}

export default function GoalsDashboardPage() {
    const router = useRouter()
    const queryClient = useQueryClient()

    const [goalToDelete, setGoalToDelete] = useState<{ period: string, name: string } | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [newGoalPeriod, setNewGoalPeriod] = useState("")
    const [searchTerm, setSearchTerm] = useState("")

    const { data: goalCycles, isLoading } = useGoalCycles()

    const deleteMutation = useMutation({
        mutationFn: (period: string) => deleteGoal(period),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['goal-cycles'] })
            setGoalToDelete(null)
        },
        onSettled: () => {
            setIsDeleting(false)
        }
    })

    const handleDelete = async () => {
        if (!goalToDelete) return
        setIsDeleting(true)
        deleteMutation.mutate(goalToDelete.period)
    }

    const availableMonthsForCreation = useMemo(() => {
        if (!goalCycles) return []
        const existingPeriods = new Set(goalCycles.map((g: any) => g.period))
        const today = new Date()
        const options = []
        for (let i = -2; i < 10; i++) {
            const d = new Date(today.getFullYear(), today.getMonth() + i, 1)
            const yearStr = d.getFullYear().toString()
            const monthStr = (d.getMonth() + 1).toString().padStart(2, '0')
            const periodStr = `${yearStr}-${monthStr}`
            if (!existingPeriods.has(periodStr)) {
                options.push({
                    value: periodStr,
                    label: d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^\w/, (c) => c.toUpperCase())
                })
            }
        }
        return options
    }, [goalCycles])

    const handleCreateNew = () => {
        if (!newGoalPeriod) return
        router.push(`/sales/goals/${newGoalPeriod}`)
    }

    if (isLoading) {
        return <div className="flex items-center justify-center p-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div></div>
    }

    const cycles = goalCycles || []

    let activeCycle = cycles.find((c: any) => c.status === 'active') || cycles[0]

    const historicalCycles = cycles.filter((c: any) => c.period !== activeCycle?.period)
        .filter((c: any) => c.month_name.toLowerCase().includes(searchTerm.toLowerCase()) || c.year.toString().includes(searchTerm))

    return (
        <div className="space-y-10 w-full xl:max-w-none max-w-[1400px] mx-auto py-8 px-4 xl:px-8">

            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                        Dashboard de Metas
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Acompanhe o desempenho do mês atual e gerencie seu time.
                    </p>
                </div>
                <div className="flex gap-2">
                    {activeCycle && (
                        <Button variant="outline" onClick={() => router.push(`/sales/goals/${activeCycle.period}`)}>
                            <Edit2 className="h-4 w-4 mr-2" />
                            Editar {activeCycle.month_name}
                        </Button>
                    )}
                    <Button onClick={() => {
                        const nextAvailable = availableMonthsForCreation[0]?.value || ""
                        setNewGoalPeriod(nextAvailable)
                        setIsCreateOpen(true)
                    }} className="bg-blue-600 hover:bg-blue-700 shadow-sm font-bold">
                        <Plus className="h-4 w-4 mr-2" />
                        NOVA META
                    </Button>
                </div>
            </div>

            {activeCycle ? (
                <CommandCenter period={activeCycle.period} />
            ) : (
                <Card className="bg-slate-50 border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                        <Target className="h-12 w-12 text-slate-300 mb-4" />
                        <h3 className="text-lg font-semibold text-slate-900">Nenhuma meta ativa</h3>
                        <p className="text-slate-500 max-w-sm mt-2">Crie sua primeira meta para visualizar o acompanhamento de vendas em tempo real.</p>
                        <Button
                            className="mt-6 bg-blue-600"
                            onClick={() => {
                                const nextAvailable = availableMonthsForCreation[0]?.value || ""
                                setNewGoalPeriod(nextAvailable)
                                setIsCreateOpen(true)
                            }}
                        >
                            Criar Próxima Meta
                        </Button>
                    </CardContent>
                </Card>
            )}

            {/* Historical Table */}
            {cycles.length > 0 && (
                <Card>
                    <CardHeader className="pb-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <CardTitle className="text-lg">Histórico de Metas</CardTitle>
                                <CardDescription>Acompanhe todos os ciclos anteriores e edições.</CardDescription>
                            </div>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input
                                    placeholder="Buscar mês/ano..."
                                    className="pl-9 h-9 border-slate-200"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-slate-50/50">
                                        <TableHead className="py-3 px-6 font-semibold w-[200px] text-xs uppercase text-slate-500">Mês</TableHead>
                                        <TableHead className="py-3 px-4 font-semibold text-xs uppercase text-slate-500">Info</TableHead>
                                        <TableHead className="py-3 px-4 font-semibold text-xs uppercase text-slate-500">Meta/Volume</TableHead>
                                        <TableHead className="py-3 px-6 text-right font-semibold text-xs uppercase text-slate-500">Ações</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {historicalCycles.map((goal: any) => (
                                        <TableRow key={goal.id} className="group border-b border-slate-100">
                                            <TableCell className="pl-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 font-bold border border-slate-200 shadow-sm">
                                                        {goal.period.split('-')[1]}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="font-semibold text-slate-900 leading-none">
                                                            {goal.month_name} {goal.year}
                                                        </span>
                                                        {goal.status === "active" ? (
                                                            <span className="text-emerald-600 text-[10px] font-bold uppercase mt-1">Ativa</span>
                                                        ) : (
                                                            <span className="text-slate-400 text-[10px] uppercase mt-1">Rascunho</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-4 px-4 text-sm text-slate-600">
                                                <div className="flex items-center gap-2">
                                                    <DollarSign className="w-4 h-4 text-slate-400" />
                                                    <span>R$ {goal.target_revenue?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-4 px-4 font-medium text-slate-700">
                                                {goal.target_items} <span className="text-slate-400 text-xs font-normal">unidades planejd.</span>
                                            </TableCell>
                                            <TableCell className="text-right pr-6 py-4">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-blue-600 hover:bg-blue-50" title="Editar Meta" onClick={() => router.push(`/sales/goals/${goal.period}`)}>
                                                        <Edit2 className="h-4 w-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost" size="icon"
                                                        className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50" title="Remover"
                                                        onClick={() => setGoalToDelete({ period: goal.period, name: `${goal.month_name} ${goal.year}` })}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {historicalCycles.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                                                Nenhum outro ciclo encontrado.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Create Dialog */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Criar Nova Meta Mensal</DialogTitle>
                        <DialogDescription>
                            Selecione o mês desejado para começar o planejamento.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Select value={newGoalPeriod} onValueChange={setNewGoalPeriod}>
                            <SelectTrigger><SelectValue placeholder="Selecione um mês" /></SelectTrigger>
                            <SelectContent>
                                {availableMonthsForCreation.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancelar</Button>
                        <Button onClick={handleCreateNew} disabled={!newGoalPeriod || newGoalPeriod === "none"}>Configurar Produtos</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation */}
            <AlertDialog open={!!goalToDelete} onOpenChange={(open) => !open && !isDeleting && setGoalToDelete(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir Meta</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tem certeza que deseja excluir as metas para <span className="font-bold text-slate-900">{goalToDelete?.name}</span>?
                            Isto apagará também toda a projeção de preços do mês.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                        <Button onClick={handleDelete} disabled={isDeleting} variant="destructive">
                            {isDeleting ? "Excluindo..." : "Excluir Meta"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
