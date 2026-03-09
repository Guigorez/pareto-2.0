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
    Pencil,
    Search,
    Check,
    ChevronsUpDown,
    ShoppingCart,
    MousePointerClick,
    X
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
import { Input } from '@/components/ui/input'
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
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover'
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command'
import { useInventory } from '@/hooks/use-inventory'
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
    const [selectedProduct, setSelectedProduct] = useState<string>('')

    useEffect(() => {
        setMounted(true)
    }, [])

    const weekStartStr = formatDate(currentMonday)

    const { data: grid, isLoading, refetch } = useAdsWeeklyGrid(weekStartStr, selectedProduct || undefined)
    const upsertWeeklyMutation = useUpsertAdsWeekly()
    const upsertDailyMutation = useUpsertAdsSpend()
    const deleteWeeklyMutation = useDeleteAdsWeekly()

    const [isAdding, setIsAdding] = useState(false)
    const [isEditing, setIsEditing] = useState(false)
    const [newPlan, setNewPlan] = useState<AdSpendWeeklyCreate>({
        product_sku: '',
        channel: 'GLOBAL',
        week_start_date: weekStartStr,
        weekly_budget: 0,
        orders_with_ads: 0,
        total_orders: 0
    })

    const [open, setOpen] = useState(false)
    const { data: inventory = [] } = useInventory(1000)

    // Editing local state for unsaved spent/orders values
    const [localSpent, setLocalSpent] = useState<Record<string, number>>({})
    const [localOrdersWithAds, setLocalOrdersWithAds] = useState<Record<string, number>>({})

    // Delete mode state
    const [isDeleting, setIsDeleting] = useState(false)
    const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set())

    // Edit mode state
    const [isEditingMode, setIsEditingMode] = useState(false)
    const [localWeeklyBudgets, setLocalWeeklyBudgets] = useState<Record<string, number>>({})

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
        if (!newPlan.product_sku) {
            toast.error("Por favor, selecione um produto")
            return
        }
        await upsertWeeklyMutation.mutateAsync({
            ...newPlan,
            channel: 'GLOBAL',
            week_start_date: weekStartStr
        })
        setIsAdding(false)
        setIsEditing(false)
        setNewPlan({ product_sku: '', channel: 'GLOBAL', week_start_date: weekStartStr, weekly_budget: 0, orders_with_ads: 0, total_orders: 0 })
        toast.success(isEditing ? "Planejamento atualizado" : "Planejamento semanal criado")
    }

    const handleUpdateSpent = (sku: string, date: string, value: number) => {
        const key = `${sku}-${date}`
        setLocalSpent(prev => ({ ...prev, [key]: value }))
    }

    const handleUpdateOrdersWithAds = (sku: string, date: string, value: number) => {
        const key = `${sku}-${date}`
        setLocalOrdersWithAds(prev => ({ ...prev, [key]: value }))
    }

    const saveSpent = async (sku: string, date: string, budget: number) => {
        const key = `${sku}-${date}`
        const spent = localSpent[key]
        const ordersWithAds = localOrdersWithAds[key]

        // Only save if at least one value was touched
        if (spent === undefined && ordersWithAds === undefined) return

        await upsertDailyMutation.mutateAsync([{
            product_sku: sku,
            channel: 'GLOBAL',
            spend_date: date,
            budget: null, // Don't overwrite budget when editing spent/orders
            spent: spent ?? null,
            orders_with_ads: ordersWithAds ?? null,
            total_orders: null
        }])

        // Clear local state for this key
        setLocalSpent(prev => { const n = { ...prev }; delete n[key]; return n; })
        setLocalOrdersWithAds(prev => { const n = { ...prev }; delete n[key]; return n; })

        toast.success("Dados salvos e consolidados")
    }

    const handleEditPlan = (row: AdSpendWeeklyGrid) => {
        setNewPlan({
            product_sku: row.product_sku,
            channel: 'GLOBAL',
            week_start_date: weekStartStr,
            weekly_budget: 0,
            orders_with_ads: 0,
            total_orders: 0
        })
        setIsAdding(true)
        setIsEditing(true)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const handleDeleteWeekly = async (sku: string) => {
        const cleanSku = sku.trim()
        if (!confirm(`Deseja excluir todo o planejamento da semana para ${cleanSku}?`)) return

        try {
            await deleteWeeklyMutation.mutateAsync({
                product_sku: cleanSku,
                channel: 'GLOBAL',
                week_start_date: weekStartStr
            })
            toast.success("Planejamento removido")
        } catch (error) {
            toast.error("Erro ao remover planejamento")
        }
    }

    const toggleSelectForDelete = (sku: string) => {
        setSelectedForDelete(prev => {
            const next = new Set(prev)
            if (next.has(sku)) next.delete(sku)
            else next.add(sku)
            return next
        })
    }

    const handleBatchDelete = async () => {
        if (selectedForDelete.size === 0) {
            toast.error("Selecione pelo menos um produto para excluir")
            return
        }
        const count = selectedForDelete.size
        if (!confirm(`Deseja excluir o planejamento de ${count} produto(s)?`)) return

        try {
            for (const sku of selectedForDelete) {
                await deleteWeeklyMutation.mutateAsync({
                    product_sku: sku.trim(),
                    channel: 'GLOBAL',
                    week_start_date: weekStartStr
                })
            }
            toast.success(`${count} planejamento(s) removido(s)`)
            setSelectedForDelete(new Set())
            setIsDeleting(false)
        } catch (error) {
            toast.error("Erro ao remover planejamentos")
        }
    }

    const cancelDeleteMode = () => {
        setIsDeleting(false)
        setSelectedForDelete(new Set())
    }

    const handleBatchSaveBudgets = async () => {
        const changedSkus = Object.keys(localWeeklyBudgets)
        if (changedSkus.length === 0) {
            setIsEditingMode(false)
            return
        }

        try {
            for (const sku of changedSkus) {
                const budget = localWeeklyBudgets[sku]
                await upsertWeeklyMutation.mutateAsync({
                    product_sku: sku.trim(),
                    channel: 'GLOBAL',
                    week_start_date: weekStartStr,
                    weekly_budget: budget,
                    orders_with_ads: 0,
                    total_orders: 0
                })
            }
            toast.success("Orçamentos atualizados")
            setLocalWeeklyBudgets({})
            setIsEditingMode(false)
        } catch (e) {
            toast.error("Erro ao salvar orçamentos")
        }
    }

    const cancelEditMode = () => {
        setIsEditingMode(false)
        setLocalWeeklyBudgets({})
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
            {/* Product Filter */}
            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 flex-1 max-w-md">
                    <Search className="h-4 w-4 text-slate-400" />
                    <Input
                        type="text"
                        placeholder="Filtrar por SKU (deixe vazio para todos)..."
                        value={selectedProduct}
                        onChange={(e) => setSelectedProduct(e.target.value)}
                        className="h-9"
                    />
                    {selectedProduct && (
                        <Button variant="ghost" size="sm" onClick={() => setSelectedProduct('')}>
                            Limpar
                        </Button>
                    )}
                </div>
            </div>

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

                <div className="flex items-center gap-2">
                    {/* Delete Mode Toggle */}
                    {isEditingMode ? (
                        <>
                            <Button
                                onClick={handleBatchSaveBudgets}
                                disabled={Object.keys(localWeeklyBudgets).length === 0 || upsertWeeklyMutation.isPending}
                                className="bg-orange-500 hover:bg-orange-600 text-white"
                                size="sm"
                            >
                                {upsertWeeklyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                                Salvar Orçamentos
                            </Button>
                            <Button variant="ghost" size="sm" onClick={cancelEditMode} className="text-slate-500 disabled:opacity-50" disabled={upsertWeeklyMutation.isPending}>
                                <X className="h-4 w-4 mr-1" /> Cancelar
                            </Button>
                        </>
                    ) : isDeleting ? (
                        <>
                            <Button
                                onClick={handleBatchDelete}
                                disabled={selectedForDelete.size === 0 || deleteWeeklyMutation.isPending}
                                className="bg-red-500 hover:bg-red-600 text-white"
                                size="sm"
                            >
                                {deleteWeeklyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Trash2 className="h-4 w-4 mr-1" />}
                                Excluir ({selectedForDelete.size})
                            </Button>
                            <Button variant="ghost" size="sm" onClick={cancelDeleteMode} className="text-slate-500 disabled:opacity-50" disabled={deleteWeeklyMutation.isPending}>
                                <X className="h-4 w-4 mr-1" /> Cancelar
                            </Button>
                        </>
                    ) : (
                        <>
                            {grid && grid.length > 0 && (
                                <>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setIsEditingMode(true)}
                                        className="text-slate-500 hover:text-orange-500 hover:border-orange-200"
                                    >
                                        <Pencil className="h-4 w-4 mr-1" /> Editar
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setIsDeleting(true)}
                                        className="text-slate-500 hover:text-red-500 hover:border-red-200"
                                    >
                                        <Trash2 className="h-4 w-4 mr-1" /> Excluir
                                    </Button>
                                </>
                            )}
                            <Button
                                onClick={() => setIsAdding(!isAdding)}
                                variant={isAdding ? "ghost" : "default"}
                                className={cn(isAdding ? "text-slate-500" : "bg-orange-500 hover:bg-orange-600")}
                                size="sm"
                            >
                                {isAdding ? "Cancelar" : <><Plus className="h-4 w-4 mr-1" /> Novo Planejamento</>}
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {/* Add Plan Form */}
            {isAdding && (
                <div className="p-4 bg-orange-50/50 dark:bg-orange-500/5 border border-orange-100 dark:border-orange-500/20 rounded-lg flex flex-wrap items-end gap-4 animate-in fade-in slide-in-from-top-2">
                    <div className="space-y-1 flex flex-col">
                        <label className="text-xs font-bold text-slate-500 uppercase px-1">Produto</label>
                        <Popover open={open} onOpenChange={setOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={open}
                                    className="w-[350px] justify-between h-9 text-left font-normal"
                                >
                                    {newPlan.product_sku
                                        ? inventory.find((item) => item.sku === newPlan.product_sku)?.product_name || newPlan.product_sku
                                        : "Selecionar produto..."}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[350px] p-0" side="bottom" align="start" avoidCollisions={false}>
                                <Command>
                                    <CommandInput placeholder="Buscar produto por nome ou SKU..." />
                                    <CommandList>
                                        <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
                                        <CommandGroup>
                                            {inventory.map((item) => (
                                                <CommandItem
                                                    key={item.material_id}
                                                    value={`${item.sku} ${item.product_name}`}
                                                    onSelect={() => {
                                                        setNewPlan(p => ({ ...p, product_sku: item.sku || '' }))
                                                        setOpen(false)
                                                    }}
                                                >
                                                    <Check
                                                        className={cn(
                                                            "mr-2 h-4 w-4",
                                                            newPlan.product_sku === item.sku ? "opacity-100" : "opacity-0"
                                                        )}
                                                    />
                                                    <div className="flex flex-col">
                                                        <span className="font-medium">{item.product_name}</span>
                                                        <span className="text-[10px] text-slate-400">SKU: {item.sku}</span>
                                                    </div>
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                    </div>

                    <div className="space-y-1 flex flex-col">
                        <label className="text-xs font-bold text-slate-500 uppercase px-1">Orçamento Semanal (R$)</label>
                        <Input
                            type="number"
                            placeholder="Ex: 700"
                            value={newPlan.weekly_budget || ''}
                            onChange={(e) => setNewPlan(p => ({ ...p, weekly_budget: parseFloat(e.target.value) || 0 }))}
                            className="w-32 h-9"
                        />
                    </div>

                    <Button onClick={handleAddPlan} disabled={upsertWeeklyMutation.isPending || !newPlan.product_sku || newPlan.weekly_budget <= 0} className="bg-emerald-600 hover:bg-emerald-700">
                        {upsertWeeklyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
                        {isEditing ? 'Salvar' : 'Confirmar Planejamento'}
                    </Button>
                </div>
            )}

            {/* Weekly Grid - Transposed Layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 pb-12">
                {grid?.map((row: AdSpendWeeklyGrid) => (
                    <div key={`${row.product_sku}`} className={cn(
                        "bg-white dark:bg-slate-900 rounded-xl border overflow-hidden flex flex-col shadow-sm transition-all relative",
                        isDeleting && selectedForDelete.has(row.product_sku)
                            ? "border-red-300 dark:border-red-800 ring-2 ring-red-200 dark:ring-red-900/50"
                            : "border-slate-200 dark:border-slate-800",
                        isDeleting && "cursor-pointer hover:border-red-200 dark:hover:border-red-900"
                    )} onClick={isDeleting ? () => toggleSelectForDelete(row.product_sku) : undefined}>
                        {/* Delete Mode Checkbox Overlay */}
                        {isDeleting && (
                            <div className="absolute top-3 right-3 z-10">
                                <div className={cn(
                                    "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-colors",
                                    selectedForDelete.has(row.product_sku)
                                        ? "bg-red-500 border-red-500 text-white"
                                        : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                )}>
                                    {selectedForDelete.has(row.product_sku) && <Check className="h-3 w-3" />}
                                </div>
                            </div>
                        )}

                        {/* Card Header: Product Info & Weekly Summary */}
                        <div className="bg-slate-50 dark:bg-slate-800/30 p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start">
                            <div className="flex-1 min-w-0 pr-4">
                                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug" title={row.product_name || `SKU: ${row.product_sku}`}>
                                    {row.product_name || `Produto S/N`}
                                </h3>
                                <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-semibold">SKU: {row.product_sku}</p>
                            </div>
                            <div className="flex flex-col items-end shrink-0">
                                <div className="text-right mt-1">
                                    <div className="font-bold text-sm text-slate-700 dark:text-slate-300 flex items-center justify-end">
                                        {formatCurrency(row.weekly_spent)}
                                        <span className="text-slate-400 text-[10px] font-normal mx-1">/</span>
                                        {isEditingMode ? (
                                            <Input
                                                type="number"
                                                value={localWeeklyBudgets[row.product_sku] ?? row.weekly_budget}
                                                onChange={(e) => setLocalWeeklyBudgets(p => ({ ...p, [row.product_sku]: parseFloat(e.target.value) || 0 }))}
                                                className="h-6 w-20 text-right px-1 py-0 text-xs font-bold border-orange-300 focus-visible:ring-1 focus-visible:ring-orange-500"
                                            />
                                        ) : (
                                            <span className="text-slate-400 text-[10px] font-normal">{formatCurrency(row.weekly_budget)}</span>
                                        )}
                                    </div>
                                    <div className="text-[9px] text-slate-400 font-medium tracking-wide uppercase mt-1" title="% Utilizado">
                                        {row.weekly_budget > 0 ? ((row.weekly_spent / row.weekly_budget) * 100).toFixed(0) : 0}% da Sem.
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Card Body: Days Table */}
                        <div className="p-0 overflow-x-auto">
                            <Table className="w-full">
                                <TableHeader>
                                    <TableRow className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/50 hover:bg-transparent">
                                        <TableHead className="py-2.5 px-4 h-auto text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dia / Orçamento</TableHead>
                                        <TableHead className="py-2.5 px-3 h-auto text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right w-[90px]">Valor Gasto</TableHead>
                                        <TableHead className="py-2.5 px-3 h-auto text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right w-[80px]" title="Pedidos com Ads">Ads</TableHead>
                                        <TableHead className="py-2.5 px-4 h-auto text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right w-[60px]" title="Pedidos Totais">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {row.days.map((day: AdSpendDailyGrid, idx: number) => {
                                        const editKey = `${row.product_sku}-${day.date}`
                                        const displaySpent = localSpent[editKey] !== undefined ? localSpent[editKey] : day.spent
                                        const displayOrdersWithAds = localOrdersWithAds[editKey] !== undefined ? localOrdersWithAds[editKey] : day.orders_with_ads
                                        const displayTotalOrders = day.total_orders

                                        const isChanged = localSpent[editKey] !== undefined || localOrdersWithAds[editKey] !== undefined
                                        const isOverBudget = displaySpent > day.budget

                                        return (
                                            <TableRow key={day.date} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 border-b border-slate-50 dark:border-slate-800/30 transition-colors">
                                                {/* Day & Budget */}
                                                <TableCell className="px-4 py-2 align-middle">
                                                    <div className="flex flex-col">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{DAYS_SHORT[idx]}</span>
                                                            <span className="text-[9px] text-slate-400">
                                                                {mounted ? new Date(new Date(day.date + 'T00:00:00')).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : "--/--"}
                                                            </span>
                                                        </div>
                                                        <div className={cn(
                                                            "text-[10px] font-semibold mt-0.5",
                                                            isOverBudget ? "text-red-500" : "text-slate-400"
                                                        )}>
                                                            Orçado: {formatCurrency(day.budget)}
                                                        </div>
                                                    </div>
                                                </TableCell>

                                                {/* Spent Input */}
                                                <TableCell className="px-3 py-2 align-middle text-right">
                                                    <div className="flex items-center justify-end gap-1 relative w-full">
                                                        <span className={cn("text-[8px] font-bold", isOverBudget ? "text-red-400" : "text-slate-400")}>R$</span>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={displaySpent || ''}
                                                            onChange={(e) => handleUpdateSpent(row.product_sku, day.date, parseFloat(e.target.value) || 0)}
                                                            className={cn(
                                                                "w-[60px] text-right text-xs font-bold p-1 rounded-sm border focus:outline-none focus:ring-1 focus:ring-emerald-400 transition-colors",
                                                                isOverBudget ? "text-red-600 border-red-200 bg-red-50 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50 focus:border-red-400"
                                                                    : (isChanged ? "text-orange-500 border-orange-200 bg-orange-50 dark:bg-orange-950/30 focus:border-orange-400"
                                                                        : "text-slate-700 bg-slate-50 border-slate-100 hover:bg-white dark:bg-slate-800/50 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800")
                                                            )}
                                                            onBlur={() => saveSpent(row.product_sku, day.date, day.budget)}
                                                        />
                                                        {isChanged && (
                                                            <div className="absolute -top-1 -right-1">
                                                                <span className="flex h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
                                                            </div>
                                                        )}
                                                    </div>
                                                </TableCell>

                                                {/* Ads Orders Input */}
                                                <TableCell className="px-3 py-2 align-middle text-right">
                                                    <input
                                                        type="number"
                                                        value={displayOrdersWithAds || ''}
                                                        onChange={(e) => handleUpdateOrdersWithAds(row.product_sku, day.date, parseInt(e.target.value) || 0)}
                                                        onBlur={() => saveSpent(row.product_sku, day.date, day.budget)}
                                                        className="w-[45px] text-right text-xs font-bold p-1 rounded-sm border bg-slate-50 border-slate-100 dark:bg-slate-800/50 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-400 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                                                        placeholder="0"
                                                    />
                                                </TableCell>

                                                {/* Total Orders */}
                                                <TableCell className="px-4 py-2 align-middle text-right">
                                                    <span className="text-xs font-bold text-slate-500 pr-1">
                                                        {displayTotalOrders}
                                                    </span>
                                                </TableCell>
                                            </TableRow>
                                        )
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    </div>
                ))}
            </div>

            {(!grid || grid.length === 0) && !isLoading && (
                <div className="bg-slate-50 border border-slate-200 border-dashed dark:bg-slate-800/20 dark:border-slate-800 rounded-xl p-12 text-center flex flex-col items-center justify-center text-slate-500">
                    <Calendar className="h-8 w-8 text-slate-300 mb-3" />
                    <p className="font-semibold text-slate-600 dark:text-slate-400">Nenhum planejamento semanal</p>
                    <p className="text-sm mt-1 max-w-sm">Adicione um novo planejamento escolhendo um produto e o orçamento no menu superior.</p>
                </div>
            )}
        </div >
    )
}
