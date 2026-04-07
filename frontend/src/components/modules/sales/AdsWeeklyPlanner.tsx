'use client'

import { useEffect, useMemo, useState } from 'react'
import {
    Calendar,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    ChevronsUpDown,
    Download,
    Loader2,
    Pencil,
    Plus,
    Save,
    Search,
    Trash2,
    X,
} from 'lucide-react'

import { toast } from 'sonner'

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
    useDeleteAdsWeekly,
    type AdSpendDailyGrid,
    type AdSpendWeeklyCreate,
    type AdSpendWeeklyGrid,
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
import { useProductGroupItems, useProductGroups } from '@/hooks/use-product-profile'

const DAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom']

const formatCurrency = (value: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

const formatPct = (value: number) =>
    `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`

const formatOptionalPct = (value?: number | null) =>
    value === undefined || value === null ? '--' : formatPct(value)

function getMonday(date: Date) {
    const clone = new Date(date)
    const day = clone.getDay()
    const diff = clone.getDate() - day + (day === 0 ? -6 : 1)
    clone.setDate(diff)
    clone.setHours(0, 0, 0, 0)
    return clone
}

function formatDate(date: Date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

const getRowId = (row: AdSpendWeeklyGrid) => row.ads_group_id ? `group-${row.ads_group_id}` : `sku-${row.product_sku.trim()}`
const escapeHtml = (value: string) =>
    value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')

const formatDateLabel = (value: string) =>
    new Date(`${value}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

export function AdsWeeklyPlanner() {
    const [mounted, setMounted] = useState(false)
    const [currentMonday, setCurrentMonday] = useState(() => getMonday(new Date()))
    const [selectedProduct, setSelectedProduct] = useState('')
    const [isAdding, setIsAdding] = useState(false)
    const [isEditing, setIsEditing] = useState(false)
    const [open, setOpen] = useState(false)
    const [expandedRowId, setExpandedRowId] = useState<string | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set())
    const [isEditingMode, setIsEditingMode] = useState(false)
    const [localSpent, setLocalSpent] = useState<Record<string, number>>({})
    const [localOrdersWithAds, setLocalOrdersWithAds] = useState<Record<string, number>>({})
    const [localWeeklyBudgets, setLocalWeeklyBudgets] = useState<Record<string, number>>({})
    const [newPlan, setNewPlan] = useState<AdSpendWeeklyCreate>({
        product_sku: '',
        ads_group_id: null,
        channel: 'GLOBAL',
        week_start_date: formatDate(getMonday(new Date())),
        weekly_budget: 0,
        orders_with_ads: 0,
        total_orders: 0,
    })

    useEffect(() => {
        setMounted(true)
    }, [])

    const weekStartStr = formatDate(currentMonday)
    const weekEnd = useMemo(() => {
        const end = new Date(currentMonday)
        end.setDate(end.getDate() + 6)
        return end
    }, [currentMonday])

    const { data: grid = [], isLoading } = useAdsWeeklyGrid(weekStartStr)
    const { data: adsGroups = [] } = useProductGroups()
    const { data: selectedGroupItems = [] } = useProductGroupItems(newPlan.ads_group_id)
    const upsertWeeklyMutation = useUpsertAdsWeekly()
    const upsertDailyMutation = useUpsertAdsSpend()
    const deleteWeeklyMutation = useDeleteAdsWeekly()

    const filteredGrid = useMemo(() => {
        const search = selectedProduct.trim().toLowerCase()
        if (!search) return grid
        return grid.filter((row) => {
            const haystacks = [
                row.product_name,
                row.product_sku,
                ...(row.member_skus ?? []),
            ]
            return haystacks.some((value) => value?.toLowerCase().includes(search))
        })
    }, [grid, selectedProduct])

    const weeklyTotals = useMemo(() => {
        return filteredGrid.reduce((acc, row) => {
            acc.budget += row.weekly_budget
            acc.spent += row.weekly_spent
            acc.ordersWithAds += row.total_orders_with_ads
            acc.totalOrders += row.total_orders
            return acc
        }, { budget: 0, spent: 0, ordersWithAds: 0, totalOrders: 0 })
    }, [filteredGrid])

    const resetPlanForm = () => {
        setNewPlan({
            product_sku: '',
            ads_group_id: null,
            channel: 'GLOBAL',
            week_start_date: weekStartStr,
            weekly_budget: 0,
            orders_with_ads: 0,
            total_orders: 0,
        })
        setIsAdding(false)
        setIsEditing(false)
    }

    const saveDailyExecution = async (row: AdSpendWeeklyGrid, date: string) => {
        const sku = row.product_sku.trim()
        const key = `${sku}-${date}`
        const spent = localSpent[key]
        const ordersWithAds = localOrdersWithAds[key]
        if (spent === undefined && ordersWithAds === undefined) return

        await upsertDailyMutation.mutateAsync([{
            ads_group_id: row.ads_group_id ?? null,
            product_sku: sku,
            channel: 'GLOBAL',
            spend_date: date,
            budget: null,
            spent: spent ?? null,
            orders_with_ads: ordersWithAds ?? null,
            total_orders: null,
        }])

        setLocalSpent((prev) => {
            const next = { ...prev }
            delete next[key]
            return next
        })
        setLocalOrdersWithAds((prev) => {
            const next = { ...prev }
            delete next[key]
            return next
        })
        toast.success('Execucao diaria salva')
    }

    const handleAddPlan = async () => {
        if (!newPlan.ads_group_id) {
            toast.error('Selecione um grupo ADS')
            return
        }

        const primaryGroupItem = selectedGroupItems.find((item) => item.is_primary) ?? selectedGroupItems[0]
        if (!primaryGroupItem?.product_sku) {
            toast.error('Esse grupo ADS precisa ter pelo menos um SKU vinculado')
            return
        }

        await upsertWeeklyMutation.mutateAsync({
            ...newPlan,
            product_sku: primaryGroupItem.product_sku,
            channel: 'GLOBAL',
            week_start_date: weekStartStr,
        })
        toast.success(isEditing ? 'Planejamento atualizado' : 'Planejamento semanal criado')
        resetPlanForm()
    }

    const handleEditPlan = (row: AdSpendWeeklyGrid) => {
        setNewPlan({
            product_sku: row.product_sku,
            ads_group_id: row.ads_group_id ?? null,
            channel: 'GLOBAL',
            week_start_date: weekStartStr,
            weekly_budget: row.weekly_budget,
            orders_with_ads: 0,
            total_orders: 0,
        })
        setIsAdding(true)
        setIsEditing(true)
    }

    const handleSingleDelete = async (row: AdSpendWeeklyGrid) => {
        const label = row.product_name || row.group_code || row.product_sku
        if (!confirm(`Deseja excluir todo o planejamento da semana para ${label}?`)) return
        await deleteWeeklyMutation.mutateAsync({
            ads_group_id: row.ads_group_id ?? null,
            product_sku: row.product_sku.trim(),
            channel: 'GLOBAL',
            week_start_date: weekStartStr,
        })
        toast.success('Planejamento removido')
    }

    const handleBatchDelete = async () => {
        if (selectedForDelete.size === 0) {
            toast.error('Selecione pelo menos um produto para excluir')
            return
        }

        if (!confirm(`Deseja excluir o planejamento de ${selectedForDelete.size} produto(s)?`)) return

        for (const rowId of selectedForDelete) {
            const row = filteredGrid.find((item) => getRowId(item) === rowId)
            if (!row) continue
            await deleteWeeklyMutation.mutateAsync({
                ads_group_id: row.ads_group_id ?? null,
                product_sku: row.product_sku.trim(),
                channel: 'GLOBAL',
                week_start_date: weekStartStr,
            })
        }

        toast.success(`${selectedForDelete.size} planejamento(s) removido(s)`)
        setSelectedForDelete(new Set())
        setIsDeleting(false)
    }

    const handleBatchSaveBudgets = async () => {
        const changedSkus = Object.keys(localWeeklyBudgets)
        if (changedSkus.length === 0) {
            setIsEditingMode(false)
            return
        }

        for (const rowId of changedSkus) {
            const row = filteredGrid.find((item) => getRowId(item) === rowId)
            if (!row) continue
            await upsertWeeklyMutation.mutateAsync({
                ads_group_id: row.ads_group_id ?? null,
                product_sku: row.product_sku.trim(),
                channel: 'GLOBAL',
                week_start_date: weekStartStr,
                weekly_budget: localWeeklyBudgets[rowId],
                orders_with_ads: 0,
                total_orders: 0,
            })
        }

        toast.success('Orcamentos atualizados')
        setLocalWeeklyBudgets({})
        setIsEditingMode(false)
    }

    const handleExportExcel = () => {
        if (filteredGrid.length === 0) {
            toast.error('Nao ha dados para exportar')
            return
        }

        const weekLabel = `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`

        const sections = filteredGrid.map((row) => {
            const productLabel = row.product_name || row.product_sku
            const skuLabel = row.member_skus.length > 1 ? row.member_skus.join(' / ') : row.product_sku

            const summaryRows = `
                <tr>
                    <th colspan="8" style="background:#f8fafc;font-size:16px;text-align:left;padding:12px 10px;border:1px solid #cbd5e1;">${escapeHtml(productLabel)}</th>
                </tr>
                <tr>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>SKUs</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${escapeHtml(skuLabel)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Orcamento semana</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(row.weekly_budget)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Gasto semana</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(row.weekly_spent)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Uso</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatPct(row.weekly_budget > 0 ? (row.weekly_spent / row.weekly_budget) * 100 : 0)}</td>
                </tr>
                <tr>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>ADS semana</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${row.total_orders_with_ads}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Total pedidos</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${row.total_orders}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>ACOS semana</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatOptionalPct(row.weekly_acos)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>TACOS semana</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatOptionalPct(row.weekly_tacos)}</td>
                </tr>
            `

            const dayRows = row.days.map((day, idx) => `
                <tr>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${DAYS_SHORT[idx]} ${formatDateLabel(day.date)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(day.budget)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(day.spent)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${day.orders_with_ads}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${day.total_orders}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatOptionalPct(day.acos)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatOptionalPct(day.tacos)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${day.spent > day.budget ? 'Acima do orcado' : 'Dentro do orcado'}</td>
                </tr>
            `).join('')

            return `
                <table style="border-collapse:collapse;width:100%;margin-bottom:24px;font-family:Arial,sans-serif;font-size:12px;">
                    ${summaryRows}
                    <tr>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Dia</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Orcamento</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Gasto</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">ADS</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Total</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">ACOS</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">TACOS</th>
                        <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Status</th>
                    </tr>
                    ${dayRows}
                </table>
            `
        }).join('')

        const totalsTable = `
            <table style="border-collapse:collapse;width:100%;margin-top:12px;font-family:Arial,sans-serif;font-size:12px;">
                <tr>
                    <th colspan="8" style="background:#0f172a;color:#ffffff;font-size:15px;text-align:left;padding:12px 10px;border:1px solid #0f172a;">Resumo da semana</th>
                </tr>
                <tr>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Orcamento total</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(weeklyTotals.budget)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Gasto total</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(weeklyTotals.spent)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Uso medio</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatPct(weeklyTotals.budget > 0 ? (weeklyTotals.spent / weeklyTotals.budget) * 100 : 0)}</td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>ADS / Total</strong></td>
                    <td style="border:1px solid #cbd5e1;padding:8px 10px;">${weeklyTotals.ordersWithAds} / ${weeklyTotals.totalOrders}</td>
                </tr>
            </table>
        `

        const html = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
                <head>
                    <meta charset="UTF-8" />
                    <meta name="ProgId" content="Excel.Sheet" />
                    <meta name="Generator" content="Pareto ADS" />
                </head>
                <body>
                    <table style="border-collapse:collapse;width:100%;margin-bottom:20px;font-family:Arial,sans-serif;">
                        <tr>
                            <td style="font-size:22px;font-weight:700;padding:8px 0;">ADS - Planejamento semanal</td>
                        </tr>
                        <tr>
                            <td style="font-size:12px;color:#475569;padding-bottom:8px;">Semana: ${weekLabel}</td>
                        </tr>
                    </table>
                    ${totalsTable}
                    <div style="height:16px;"></div>
                    ${sections}
                </body>
            </html>
        `

        const blob = new Blob(['\ufeff', html], {
            type: 'application/vnd.ms-excel;charset=utf-8;',
        })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `ads-semana-${weekStartStr}.xls`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
        toast.success('Planilha exportada')
    }

    if (isLoading) {
        return (
            <div className="flex h-48 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
            </div>
        )
    }

    const renderExpandedDay = (row: AdSpendWeeklyGrid, day: AdSpendDailyGrid, idx: number) => {
        const key = `${row.product_sku}-${day.date}`
        const displaySpent = localSpent[key] !== undefined ? localSpent[key] : day.spent
        const displayOrdersWithAds = localOrdersWithAds[key] !== undefined ? localOrdersWithAds[key] : day.orders_with_ads
        const isChanged = localSpent[key] !== undefined || localOrdersWithAds[key] !== undefined
        const isOverBudget = displaySpent > day.budget

        return (
            <div
                key={day.date}
                className={cn(
                    'grid grid-cols-[110px_140px_140px_140px_120px_120px_1fr] items-center gap-4 border-b px-4 py-3 last:border-b-0',
                    isOverBudget ? 'border-rose-100 bg-rose-50/30' : 'border-slate-100'
                )}
            >
                <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-700">{DAYS_SHORT[idx]}</div>
                    <div className="text-xs text-slate-500">
                        {mounted ? new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '--/--'}
                    </div>
                </div>

                <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Gasto</div>
                    <input
                        type="number"
                        step="0.01"
                        value={displaySpent || ''}
                        onChange={(e) => setLocalSpent((prev) => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))}
                        onBlur={() => saveDailyExecution(row, day.date)}
                        className={cn(
                            'h-9 w-full rounded-md border px-2 text-right text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-400',
                            isOverBudget ? 'border-rose-200 bg-white text-rose-600' :
                                isChanged ? 'border-orange-200 bg-white text-orange-600' :
                                    'border-slate-200 bg-white text-slate-700'
                        )}
                    />
                </div>

                <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Ads</div>
                    <input
                        type="number"
                        value={displayOrdersWithAds || ''}
                        onChange={(e) => setLocalOrdersWithAds((prev) => ({ ...prev, [key]: parseInt(e.target.value) || 0 }))}
                        onBlur={() => saveDailyExecution(row, day.date)}
                        className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-right text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        placeholder="0"
                    />
                </div>

                <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</div>
                    <div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">
                        {day.total_orders}
                    </div>
                </div>

                <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">ACOS</div>
                    <div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">
                        {formatOptionalPct(day.acos)}
                    </div>
                </div>

                <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">TACOS</div>
                    <div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">
                        {formatOptionalPct(day.tacos)}
                    </div>
                </div>

                <div className={cn('text-xs', isOverBudget ? 'text-rose-600' : 'text-slate-500')}>
                    Orçamento do dia: {formatCurrency(day.budget)}
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" onClick={() => setCurrentMonday((prev) => { const next = new Date(prev); next.setDate(next.getDate() - 7); return next })}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 shadow-sm">
                            <Calendar className="h-4 w-4 text-orange-500" />
                            <span className="min-w-[180px] text-center text-sm font-bold">
                                {mounted ? `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}` : 'Carregando semana...'}
                            </span>
                        </div>
                        <Button variant="outline" size="icon" onClick={() => setCurrentMonday((prev) => { const next = new Date(prev); next.setDate(next.getDate() + 7); return next })}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>

                    <div className="flex items-center gap-2">
                        <Search className="h-4 w-4 text-slate-400" />
                        <Input type="text" placeholder="Filtrar por grupo, SKU ou nome..." value={selectedProduct} onChange={(e) => setSelectedProduct(e.target.value)} className="h-9 w-full sm:w-[260px]" />
                        {selectedProduct && <Button variant="ghost" size="sm" onClick={() => setSelectedProduct('')}>Limpar</Button>}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {filteredGrid.length > 0 && !isDeleting && !isEditingMode && (
                        <>
                            <Button variant="outline" size="sm" onClick={handleExportExcel}>
                                <Download className="mr-1 h-4 w-4" />
                                Exportar Excel
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => setIsEditingMode(true)}><Pencil className="mr-1 h-4 w-4" />Editar orcamentos</Button>
                            <Button variant="outline" size="sm" onClick={() => setIsDeleting(true)}><Trash2 className="mr-1 h-4 w-4" />Excluir</Button>
                        </>
                    )}
                    {isEditingMode && (
                        <>
                            <Button size="sm" onClick={handleBatchSaveBudgets} disabled={Object.keys(localWeeklyBudgets).length === 0 || upsertWeeklyMutation.isPending} className="bg-orange-500 text-white hover:bg-orange-600">
                                {upsertWeeklyMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}Salvar orcamentos
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => { setIsEditingMode(false); setLocalWeeklyBudgets({}) }}><X className="mr-1 h-4 w-4" />Cancelar</Button>
                        </>
                    )}
                    {isDeleting && (
                        <>
                            <Button size="sm" onClick={handleBatchDelete} disabled={selectedForDelete.size === 0 || deleteWeeklyMutation.isPending} className="bg-red-500 text-white hover:bg-red-600">
                                {deleteWeeklyMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}Excluir ({selectedForDelete.size})
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => { setSelectedForDelete(new Set()); setIsDeleting(false) }}><X className="mr-1 h-4 w-4" />Cancelar</Button>
                        </>
                    )}
                    <Button onClick={() => { if (isAdding) resetPlanForm(); else setIsAdding(true) }} variant={isAdding ? 'ghost' : 'default'} className={cn(isAdding ? 'text-slate-600' : 'bg-orange-500 hover:bg-orange-600')} size="sm">
                        {isAdding ? 'Cancelar' : <><Plus className="mr-1 h-4 w-4" />Novo planejamento</>}
                    </Button>
                </div>
            </div>

            {isAdding && (
                <div className="flex flex-wrap items-end gap-4 rounded-xl border border-orange-100 bg-orange-50/60 p-4">
                    <div className="flex flex-col space-y-1">
                        <label className="px-1 text-xs font-bold uppercase text-slate-500">Grupo do produto</label>
                        <Popover open={open} onOpenChange={setOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" aria-expanded={open} className="h-9 w-[350px] justify-between text-left font-normal">
                                    {newPlan.ads_group_id
                                        ? adsGroups.find((group) => group.id === newPlan.ads_group_id)?.name || 'Grupo selecionado'
                                        : 'Selecionar grupo comercial...'}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[350px] p-0" side="bottom" align="start" avoidCollisions={false}>
                                <Command>
                                    <CommandInput placeholder="Buscar grupo comercial por nome ou codigo..." />
                                    <CommandList>
                                        <CommandEmpty>Nenhum grupo encontrado.</CommandEmpty>
                                        <CommandGroup>
                                            {adsGroups.map((group) => (
                                                <CommandItem key={group.id} value={`${group.code} ${group.name}`} onSelect={() => {
                                                    setNewPlan((prev) => ({ ...prev, ads_group_id: group.id, product_sku: '' }))
                                                    setOpen(false)
                                                }}>
                                                    <Check className={cn('mr-2 h-4 w-4', newPlan.ads_group_id === group.id ? 'opacity-100' : 'opacity-0')} />
                                                    <div className="flex flex-col">
                                                        <span className="font-medium">{group.name}</span>
                                                        <span className="text-[10px] text-slate-400">Codigo: {group.code}</span>
                                                    </div>
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                        {newPlan.ads_group_id && selectedGroupItems.length > 0 && (
                            <p className="px-1 text-[11px] text-slate-500">
                                SKUs do grupo: {selectedGroupItems.map((item) => item.product_sku).join(', ')}
                            </p>
                        )}
                    </div>
                    <div className="flex flex-col space-y-1">
                        <label className="px-1 text-xs font-bold uppercase text-slate-500">Orcamento semanal (R$)</label>
                        <Input type="number" placeholder="Ex: 700" value={newPlan.weekly_budget || ''} onChange={(e) => setNewPlan((prev) => ({ ...prev, weekly_budget: parseFloat(e.target.value) || 0 }))} className="h-9 w-32" />
                    </div>
                    <Button onClick={handleAddPlan} disabled={upsertWeeklyMutation.isPending || !newPlan.ads_group_id || newPlan.weekly_budget <= 0} className="bg-emerald-600 hover:bg-emerald-700">
                        {upsertWeeklyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                        {isEditing ? 'Salvar' : 'Confirmar planejamento'}
                    </Button>
                    {adsGroups.length === 0 && (
                        <p className="text-sm text-slate-500">
                            Cadastre os grupos em Perfil do Produto para planejar anuncios compartilhados entre 127V e 220V.
                        </p>
                    )}
                </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <Table className="min-w-[1500px]">
                    <TableHeader>
                        <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                            <TableHead className="w-[42%] min-w-[520px] px-4 py-3 text-[11px] uppercase tracking-wider text-slate-500">Produto</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">Orcamento</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">Gasto</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">Uso</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">Ads</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">Total</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">ACOS semana</TableHead>
                            <TableHead className="text-right text-[11px] uppercase tracking-wider text-slate-500">TACOS semana</TableHead>
                            <TableHead className="w-[120px] text-right text-[11px] uppercase tracking-wider text-slate-500">Acoes</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredGrid.flatMap((row: AdSpendWeeklyGrid) => {
                            const rowId = getRowId(row)
                            const budgetUsage = row.weekly_budget > 0 ? (row.weekly_spent / row.weekly_budget) * 100 : 0
                            const isExpanded = expandedRowId === rowId
                            const mainRow = (
                                <TableRow key={rowId} className={cn('border-b border-slate-100 hover:bg-slate-50/40', isDeleting && selectedForDelete.has(rowId) && 'bg-red-50/70')}>
                                    <TableCell className="w-[42%] min-w-[520px] px-4 py-4">
                                        <button type="button" onClick={() => setExpandedRowId((prev) => prev === rowId ? null : rowId)} className="flex w-full items-start gap-3 text-left">
                                            <span className="mt-0.5 text-slate-400">{isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-semibold text-slate-900">{row.product_name || 'Produto sem nome'}</span>
                                                <span className="font-mono text-[11px] text-slate-500">
                                                    {row.member_skus.length > 1 ? row.member_skus.join(' / ') : row.product_sku}
                                                </span>
                                            </div>
                                        </button>
                                    </TableCell>
                                    <TableCell className="py-4 text-right">{isEditingMode ? <div className="flex justify-end"><Input type="number" value={localWeeklyBudgets[rowId] ?? row.weekly_budget} onChange={(e) => setLocalWeeklyBudgets((prev) => ({ ...prev, [rowId]: parseFloat(e.target.value) || 0 }))} className="h-8 w-28 text-right text-sm font-semibold border-orange-300 focus-visible:ring-1 focus-visible:ring-orange-500" /></div> : <span className="text-sm font-medium text-slate-700">{formatCurrency(row.weekly_budget)}</span>}</TableCell>
                                    <TableCell className="py-4 text-right"><span className="text-sm font-semibold text-slate-900">{formatCurrency(row.weekly_spent)}</span></TableCell>
                                    <TableCell className="py-4 text-right"><span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold', budgetUsage >= 100 ? 'bg-rose-100 text-rose-700' : budgetUsage >= 85 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700')}>{formatPct(budgetUsage)}</span></TableCell>
                                    <TableCell className="py-4 text-right text-sm text-slate-700">{row.total_orders_with_ads}</TableCell>
                                    <TableCell className="py-4 text-right text-sm text-slate-700">{row.total_orders}</TableCell>
                                    <TableCell className="py-4 text-right text-sm text-slate-700">{formatOptionalPct(row.weekly_acos)}</TableCell>
                                    <TableCell className="py-4 text-right text-sm text-slate-700">{formatOptionalPct(row.weekly_tacos)}</TableCell>
                                    <TableCell className="py-4 text-right">
                                        {isDeleting ? <button type="button" onClick={() => setSelectedForDelete((prev) => { const next = new Set(prev); if (next.has(rowId)) next.delete(rowId); else next.add(rowId); return next })} className={cn('inline-flex h-7 w-7 items-center justify-center rounded-md border-2 transition-colors', selectedForDelete.has(rowId) ? 'border-red-500 bg-red-500 text-white' : 'border-slate-300 bg-white text-transparent')}><Check className="h-3 w-3" /></button> : <div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => handleEditPlan(row)}><Pencil className="h-3.5 w-3.5" /></Button><Button variant="outline" size="sm" onClick={() => void handleSingleDelete(row)}><Trash2 className="h-3.5 w-3.5" /></Button></div>}
                                    </TableCell>
                                </TableRow>
                            )

                            if (!isExpanded) return [mainRow]

                            const detailsRow = (
                                <TableRow key={`${rowId}-details`} className="bg-slate-50/50 hover:bg-slate-50/50">
                                    <TableCell colSpan={9} className="px-6 py-4">
                                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                        <div className="grid grid-cols-[110px_140px_140px_140px_120px_120px_1fr] gap-4 border-b bg-slate-50 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                            <div>Dia</div>
                                            <div>Gasto</div>
                                            <div>Ads</div>
                                            <div>Total</div>
                                            <div>ACOS</div>
                                            <div>TACOS</div>
                                            <div>Orçamento</div>
                                        </div>
                                            {row.days.map((day: AdSpendDailyGrid, idx: number) => renderExpandedDay(row, day, idx))}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )

                            return [mainRow, detailsRow]
                        })}

                        {filteredGrid.length > 0 && (
                            <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                                <TableCell className="px-4 py-4 text-sm font-semibold text-slate-900">Total da semana</TableCell>
                                <TableCell className="py-4 text-right text-sm font-semibold text-slate-700">{formatCurrency(weeklyTotals.budget)}</TableCell>
                                <TableCell className="py-4 text-right text-sm font-semibold text-slate-900">{formatCurrency(weeklyTotals.spent)}</TableCell>
                                <TableCell className="py-4 text-right"><span className="inline-flex rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700">{formatPct(weeklyTotals.budget > 0 ? (weeklyTotals.spent / weeklyTotals.budget) * 100 : 0)}</span></TableCell>
                                <TableCell className="py-4 text-right text-sm font-semibold text-slate-700">{weeklyTotals.ordersWithAds}</TableCell>
                                <TableCell className="py-4 text-right text-sm font-semibold text-slate-700">{weeklyTotals.totalOrders}</TableCell>
                                <TableCell className="py-4 text-right text-sm font-semibold text-slate-700">--</TableCell>
                                <TableCell className="py-4 text-right text-sm font-semibold text-slate-700">--</TableCell>
                                <TableCell />
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {filteredGrid.length === 0 && !isLoading && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-12 text-center text-slate-500">
                    <Calendar className="mb-3 h-8 w-8 text-slate-300" />
                    <p className="font-semibold text-slate-600">Nenhum planejamento semanal</p>
                    <p className="mt-1 max-w-sm text-sm">Adicione um novo planejamento para que os produtos aparecam na mesa principal da semana.</p>
                </div>
            )}
        </div>
    )
}
