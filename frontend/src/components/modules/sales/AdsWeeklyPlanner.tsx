'use client'

import { useState, useMemo, useCallback, useEffect } from 'react'
import {
    Plus,
    Save,
    Trash2,
    Loader2,
    ChevronLeft,
    ChevronRight,
    Calendar,
    CheckCircle2,
    Pencil
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import {
    useAdsWeeklyGrid,
    useUpsertAdsWeekly,
    useUpsertAdsSpend,
    useDeleteAdSpend,
    useDeleteAdsWeekly,
    type AdSpendWeeklyGrid,
    type AdSpendDailyGrid,
    type AdSpendWeeklyCreate,
} from '@/hooks/use-ads'
import { toast } from 'sonner'

const formatCurrency = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const DAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function getMonday(d: Date) {
    const day = d.getDay()
    const diff = d.getDate() - day + (day === 0 ? -6 : 1) // adjust when day is sunday
    const monday = new Date(d.setDate(diff))
    monday.setHours(0, 0, 0, 0)
    return monday
}

function formatDate(d: Date) {
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

export function AdsWeeklyPlanner() {
    const [mounted, setMounted] = useState(false)
    const [currentMonday, setCurrentMonday] = useState(() => getMonday(new Date()))

    useEffect(() => {
        setMounted(true)
    }, [])

    const weekStartStr = formatDate(currentMonday)

    const { data: grid, isLoading, refetch } = useAdsWeeklyGrid(weekStartStr)
    const upsertWeeklyMutation = useUpsertAdsWeekly()
    const upsertDailyMutation = useUpsertAdsSpend()
    const deleteMutation = useDeleteAdSpend()
    const deleteWeeklyMutation = useDeleteAdsWeekly()

    const [isAdding, setIsAdding] = useState(false)
    const [isEditing, setIsEditing] = useState(false)
    const [newPlan, setNewPlan] = useState<AdSpendWeeklyCreate>({
        product_sku: '',
        channel: 'SHOPEE',
        week_start_date: weekStartStr,
        weekly_budget: 0
    })

    // Editing local state for unsaved spent values
    const [localSpent, setLocalSpent] = useState<Record<string, number>>({})

    const nextWeek = () => {
        const next = new Date(currentMonday)
        next.setDate(next.getDate() + 7)
        setCurrentMonday(next)
    }

    const prevWeek = () => {
        const prev = new Date(currentMonday)
        prev.setDate(prev.getDate() - 7)
        setCurrentMonday(prev)
    }

    const handleAddPlan = async () => {
        if (!newPlan.product_sku || newPlan.weekly_budget <= 0) {
            toast.error("Preencha o SKU e o orçamento")
            return
        }
        await upsertWeeklyMutation.mutateAsync({
            ...newPlan,
            week_start_date: weekStartStr
        })
        setIsAdding(false)
        setIsEditing(false)
        setNewPlan({ product_sku: '', channel: 'SHOPEE', week_start_date: weekStartStr, weekly_budget: 0 })
        toast.success(isEditing ? "Planejamento atualizado" : "Planejamento semanal criado")
    }

    const handleUpdateSpent = (sku: string, channel: string, date: string, value: number) => {
        const key = `${sku}-${channel}-${date}`
        setLocalSpent(prev => ({ ...prev, [key]: value }))
    }

    const saveSpent = async (sku: string, channel: string, date: string, budget: number) => {
        const key = `${sku}-${channel}-${date}`
        const spent = localSpent[key]
        if (spent === undefined) return

        await upsertDailyMutation.mutateAsync([{
            product_sku: sku,
            channel: channel,
            spend_date: date,
            budget: budget,
            spent: spent
        }])

        // Remove from local state after save
        const newLocal = { ...localSpent }
        delete newLocal[key]
        setLocalSpent(newLocal)
        toast.success("Gasto salvo")
    }

    const handleEditPlan = (row: AdSpendWeeklyGrid) => {
        setNewPlan({
            product_sku: row.product_sku,
            channel: row.channel,
            week_start_date: weekStartStr,
            weekly_budget: row.weekly_budget
        })
        setIsAdding(true)
        setIsEditing(true)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const handleDeleteWeekly = async (sku: string, channel: string) => {
        if (!confirm(`Deseja excluir todo o planejamento da semana para ${sku} no ${channel}?`)) return

        try {
            await deleteWeeklyMutation.mutateAsync({
                product_sku: sku,
                channel: channel,
                week_start_date: weekStartStr
            })
            toast.success("Planejamento removido")
        } catch (error) {
            toast.error("Erro ao remover planejamento")
        }
    }

    if (isLoading) {
        return (
            <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
        )
    }

    return (
        <div className="space-y-4">
            {/* Week Selector & Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon" onClick={prevWeek}>
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <div className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 rounded-md border border-slate-200 dark:border-slate-800 shadow-sm">
                        <Calendar className="h-4 w-4 text-orange-500" />
                        <span className="text-sm font-bold min-w-[180px] text-center">
                            {mounted ? (
                                <>
                                    {currentMonday.toLocaleDateString('pt-BR')} - {new Date(new Date(currentMonday).setDate(currentMonday.getDate() + 6)).toLocaleDateString('pt-BR')}
                                </>
                            ) : (
                                "Carregando semana..."
                            )}
                        </span>
                    </div>
                    <Button variant="outline" size="icon" onClick={nextWeek}>
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>

                <Button
                    onClick={() => setIsAdding(!isAdding)}
                    variant={isAdding ? "ghost" : "default"}
                    className={cn(isAdding ? "text-slate-500" : "bg-orange-500 hover:bg-orange-600")}
                >
                    {isAdding ? "Cancelar" : <><Plus className="h-4 w-4 mr-1" /> Novo Planejamento</>}
                </Button>
            </div>

            {/* Add Plan Form */}
            {isAdding && (
                <div className="p-4 bg-orange-50/50 dark:bg-orange-500/5 border border-orange-100 dark:border-orange-500/20 rounded-lg flex flex-wrap items-end gap-4 animate-in fade-in slide-in-from-top-2">
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 uppercase">SKU</label>
                        <input
                            type="text"
                            value={newPlan.product_sku}
                            onChange={(e) => setNewPlan(p => ({ ...p, product_sku: e.target.value }))}
                            className="flex h-9 w-32 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm ring-offset-background"
                            placeholder="Ex: 390"
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 uppercase">Marketplace</label>
                        <select
                            value={newPlan.channel}
                            onChange={(e) => setNewPlan(p => ({ ...p, channel: e.target.value }))}
                            className="flex h-9 w-32 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm ring-offset-background"
                        >
                            <option value="SHOPEE">SHOPEE</option>
                            <option value="ML">ML</option>
                            <option value="MAGALU">MAGALU</option>
                            <option value="AMAZON">AMAZON</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 uppercase">Orç. Semanal (R$)</label>
                        <input
                            type="number"
                            value={newPlan.weekly_budget || ''}
                            onChange={(e) => setNewPlan(p => ({ ...p, weekly_budget: parseFloat(e.target.value) || 0 }))}
                            className="flex h-9 w-32 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm ring-offset-background"
                            placeholder="Ex: 350.00"
                        />
                    </div>
                    <Button onClick={handleAddPlan} disabled={upsertWeeklyMutation.isPending} className="bg-emerald-600 hover:bg-emerald-700">
                        {upsertWeeklyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                        {isEditing ? 'Salvar' : 'Criar'}
                    </Button>
                </div>
            )}

            {/* Weekly Grid Table */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="overflow-x-auto shadow-inner">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/50 dark:bg-slate-800/30">
                                <TableHead className="py-3 px-4 w-32 font-bold text-slate-500 uppercase text-[10px]">Produto</TableHead>
                                <TableHead className="py-3 font-bold text-slate-500 uppercase text-[10px]">Mkt</TableHead>
                                {DAYS_SHORT.map((day, idx) => (
                                    <TableHead key={day} className="py-3 text-center min-w-[100px] font-bold text-slate-500 uppercase text-[10px]">
                                        {day}
                                        <div className="text-[9px] font-normal text-slate-400">
                                            {mounted ? new Date(new Date(currentMonday).setDate(currentMonday.getDate() + idx)).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : "--/--"}
                                        </div>
                                    </TableHead>
                                ))}
                                <TableHead className="py-3 text-right font-bold text-slate-500 uppercase text-[10px]">Total Sem.</TableHead>
                                <TableHead className="py-3 text-center font-bold text-slate-500 uppercase text-[10px] w-20">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {grid?.map((row: AdSpendWeeklyGrid) => (
                                <TableRow key={`${row.product_sku}-${row.channel}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 group">
                                    <TableCell className="px-4 py-3">
                                        <div className="font-bold text-sm">{row.product_sku}</div>
                                        <div className="text-[10px] text-slate-400 truncate max-w-[120px]">{row.product_name}</div>
                                    </TableCell>
                                    <TableCell className="py-3">
                                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                            {row.channel}
                                        </span>
                                    </TableCell>

                                    {row.days.map((day: AdSpendDailyGrid) => {
                                        const editKey = `${row.product_sku}-${row.channel}-${day.date}`
                                        const displaySpent = localSpent[editKey] !== undefined ? localSpent[editKey] : day.spent
                                        const isChanged = localSpent[editKey] !== undefined
                                        const isOverBudget = displaySpent > day.budget

                                        return (
                                            <TableCell key={day.date} className="p-1 border-x border-slate-50 dark:border-slate-800/50">
                                                <div className="flex flex-col items-center gap-1 group/day">
                                                    <div className={cn(
                                                        "text-[9px]",
                                                        isOverBudget ? "text-red-500 font-bold" : "text-slate-400"
                                                    )}>
                                                        {formatCurrency(day.budget)}
                                                    </div>
                                                    <div className="relative">
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={displaySpent || ''}
                                                            onChange={(e) => handleUpdateSpent(row.product_sku, row.channel, day.date, parseFloat(e.target.value) || 0)}
                                                            className={cn(
                                                                "w-[85px] text-center text-sm font-bold p-1 rounded transition-all focus:outline-none focus:ring-1 focus:ring-orange-400 bg-transparent",
                                                                isOverBudget ? "text-red-600 dark:text-red-400" : (isChanged ? "text-orange-500 outline-orange-200" : "text-slate-700 dark:text-slate-300"),
                                                                day.spent > 0 && !isChanged ? "bg-slate-50 dark:bg-slate-800/50" : "bg-white dark:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                                                            )}
                                                            onBlur={() => saveSpent(row.product_sku, row.channel, day.date, day.budget)}
                                                        />
                                                        {isChanged && (
                                                            <div className="absolute -top-1 -right-1">
                                                                <span className="flex h-2 w-2 rounded-full bg-orange-500 animate-pulse" />
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </TableCell>
                                        )
                                    })}

                                    <TableCell className="text-right px-4">
                                        <div className="font-bold text-sm">{formatCurrency(row.weekly_spent)}</div>
                                        <div className="text-[9px] text-slate-400">
                                            {row.weekly_budget > 0 ? ((row.weekly_spent / row.weekly_budget) * 100).toFixed(0) : 0}% do orç.
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center px-4">
                                        <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-slate-400 hover:text-orange-500"
                                                onClick={() => handleEditPlan(row)}
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-slate-400 hover:text-red-500"
                                                onClick={() => handleDeleteWeekly(row.product_sku, row.channel)}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}

                            {(!grid || grid.length === 0) && !isLoading && (
                                <TableRow>
                                    <TableCell colSpan={10} className="py-20 text-center text-slate-400">
                                        Nenhum planejamento semanal encontrado para este período.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </div>
    )
}
