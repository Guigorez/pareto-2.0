'use client'
import { useEffect, useMemo, useState } from 'react'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Loader2, Pencil, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useAdsWeeklyGrid, useDeleteAdsWeekly, useUpsertAdsSpend, useUpsertAdsWeekly, type AdSpendDailyGrid, type AdSpendWeeklyCreate, type AdSpendWeeklyGrid } from '@/hooks/use-ads'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useProductGroupItems, useProductGroups, useProductProfileCatalog } from '@/hooks/use-product-profile'

const DAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom']
const MARKETPLACE_OPTIONS = [{ value: 'ML', label: 'Mercado Livre' }, { value: 'AMAZON', label: 'Amazon' }, { value: 'SHOPEE', label: 'Shopee' }, { value: 'MAGALU', label: 'Magalu' }, { value: 'SITE', label: 'Site' }]

type GroupedProductRow = { id: string; product_name: string; product_sku: string; member_skus: string[]; weekly_budget: number; weekly_spent: number; total_orders_with_ads: number; total_orders: number; marketplaces: AdSpendWeeklyGrid[]; _adsRevenue: number; _totalRevenue: number; weekly_acos?: number; weekly_tacos?: number }

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
const formatPct = (value: number) => `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`
const formatOptionalPct = (value?: number | null) => value === undefined || value === null ? '--' : formatPct(value)
const getAcosDisplay = (acos: number | null | undefined, spent: number, orders: number) => {
    if (acos != null) return formatOptionalPct(acos);
    if (spent > 0 && orders === 0) return '0%';
    return '--';
}
const getMonday = (date: Date) => { const d = new Date(date); const day = d.getDay(); d.setDate(d.getDate() - day + (day === 0 ? -6 : 1)); d.setHours(0, 0, 0, 0); return d }
const formatDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const getRowId = (row: AdSpendWeeklyGrid) => row.ads_group_id ? `group-${row.ads_group_id}-${row.marketplace ?? row.channel}` : `sku-${row.product_sku.trim()}-${row.marketplace ?? row.channel}`
const getProductGroupKey = (row: AdSpendWeeklyGrid) => row.ads_group_id ? `group-${row.ads_group_id}` : `sku-${row.product_sku.trim()}`
const getDailyKey = (row: AdSpendWeeklyGrid, day: string) => `${row.ads_group_id ?? row.product_sku.trim()}-${row.marketplace ?? row.channel}-${day}`
const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const formatDateLabel = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const formatMarketplaceLabel = (value?: string | null) => MARKETPLACE_OPTIONS.find((option) => option.value === (value || '').trim().toUpperCase())?.label || (value || 'Global')

export function AdsWeeklyPlanner() {
  const [mounted, setMounted] = useState(false)
  const [currentMonday, setCurrentMonday] = useState(() => getMonday(new Date()))
  const [selectedProduct, setSelectedProduct] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null)
  const [expandedMarketplaceIds, setExpandedMarketplaceIds] = useState<Set<string>>(new Set())
  const [isDeleting, setIsDeleting] = useState(false)
  const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set())
  const [isEditingMode, setIsEditingMode] = useState(false)
  const [localSpent, setLocalSpent] = useState<Record<string, number>>({})
  const [localOrdersWithAds, setLocalOrdersWithAds] = useState<Record<string, number>>({})
  const [localWeeklyBudgets, setLocalWeeklyBudgets] = useState<Record<string, number>>({})
  const [newPlan, setNewPlan] = useState<AdSpendWeeklyCreate>({ product_sku: '', ads_group_id: null, channel: 'GLOBAL', marketplace: 'ML', week_start_date: formatDate(getMonday(new Date())), weekly_budget: 0, orders_with_ads: 0, total_orders: 0 })
  useEffect(() => setMounted(true), [])

  const weekStartStr = formatDate(currentMonday)
  const weekEnd = useMemo(() => { const end = new Date(currentMonday); end.setDate(end.getDate() + 6); return end }, [currentMonday])
  const { data: grid = [], isLoading } = useAdsWeeklyGrid(weekStartStr)
  const { data: adsGroups = [] } = useProductGroups()
  const { data: catalog = [] } = useProductProfileCatalog()
  const { data: selectedGroupItems = [] } = useProductGroupItems(newPlan.ads_group_id)
  const upsertWeeklyMutation = useUpsertAdsWeekly()
  const upsertDailyMutation = useUpsertAdsSpend()
  const deleteWeeklyMutation = useDeleteAdsWeekly()

  const filteredGrid = useMemo(() => {
    const search = selectedProduct.trim().toLowerCase()
    if (!search) return grid
    return grid.filter((row) => [row.product_name, row.product_sku, formatMarketplaceLabel(row.marketplace ?? row.channel), ...(row.member_skus ?? [])].some((value) => value?.toLowerCase().includes(search)))
  }, [grid, selectedProduct])

  const groupedProducts = useMemo<GroupedProductRow[]>(() => {
    const map = new Map<string, GroupedProductRow>()
    filteredGrid.forEach((row) => {
      const key = getProductGroupKey(row)
      const adsRevenue = (row.weekly_acos && row.weekly_acos > 0) ? (row.weekly_spent / (row.weekly_acos / 100)) : 0
      const totalRevenue = (row.weekly_tacos && row.weekly_tacos > 0) ? (row.weekly_spent / (row.weekly_tacos / 100)) : 0

      const current = map.get(key)
      if (current) {
        current.weekly_budget += row.weekly_budget
        current.weekly_spent += row.weekly_spent
        current.total_orders_with_ads += row.total_orders_with_ads
        current.total_orders += row.total_orders
        current._adsRevenue += adsRevenue
        current._totalRevenue += totalRevenue
        current.marketplaces.push(row)
        current.member_skus = Array.from(new Set([...current.member_skus, ...(row.member_skus ?? [])]))
        return
      }
      map.set(key, { id: key, product_name: row.product_name || row.product_sku, product_sku: row.product_sku, member_skus: [...(row.member_skus ?? [])], weekly_budget: row.weekly_budget, weekly_spent: row.weekly_spent, total_orders_with_ads: row.total_orders_with_ads, total_orders: row.total_orders, marketplaces: [row], _adsRevenue: adsRevenue, _totalRevenue: totalRevenue })
    })
    return Array.from(map.values()).map((group) => ({
      ...group,
      marketplaces: [...group.marketplaces].sort((a, b) => formatMarketplaceLabel(a.marketplace ?? a.channel).localeCompare(formatMarketplaceLabel(b.marketplace ?? b.channel), 'pt-BR')),
      weekly_acos: group._adsRevenue > 0 ? (group.weekly_spent / group._adsRevenue) * 100 : undefined,
      weekly_tacos: group._totalRevenue > 0 ? (group.weekly_spent / group._totalRevenue) * 100 : undefined
    }))
  }, [filteredGrid])

  const weeklyTotals = useMemo(() => {
    let budget = 0, spent = 0, ordersWithAds = 0, totalOrders = 0, adsRevenue = 0, totalRevenue = 0
    filteredGrid.forEach((row) => {
      budget += row.weekly_budget
      spent += row.weekly_spent
      ordersWithAds += row.total_orders_with_ads
      totalOrders += row.total_orders
      if (row.weekly_acos && row.weekly_acos > 0) adsRevenue += row.weekly_spent / (row.weekly_acos / 100)
      if (row.weekly_tacos && row.weekly_tacos > 0) totalRevenue += row.weekly_spent / (row.weekly_tacos / 100)
    })
    return {
      budget, spent, ordersWithAds, totalOrders,
      acos: adsRevenue > 0 ? (spent / adsRevenue) * 100 : undefined,
      tacos: totalRevenue > 0 ? (spent / totalRevenue) * 100 : undefined
    }
  }, [filteredGrid])

  const resetPlanForm = () => { setNewPlan({ product_sku: '', ads_group_id: null, channel: 'GLOBAL', marketplace: 'ML', week_start_date: weekStartStr, weekly_budget: 0, orders_with_ads: 0, total_orders: 0 }); setIsAdding(false); setIsEditing(false) }
  const toggleMarketplaceExpanded = (rowId: string) => setExpandedMarketplaceIds((prev) => { const next = new Set(prev); next.has(rowId) ? next.delete(rowId) : next.add(rowId); return next })
  const toggleDeleteSelection = (rowId: string) => setSelectedForDelete((prev) => { const next = new Set(prev); next.has(rowId) ? next.delete(rowId) : next.add(rowId); return next })

  const saveDailyExecution = async (row: AdSpendWeeklyGrid, date: string) => {
    const key = getDailyKey(row, date)
    const spent = localSpent[key]
    const ordersWithAds = localOrdersWithAds[key]
    if (spent === undefined && ordersWithAds === undefined) return
    const finalSpent = spent === undefined ? undefined : Number.isNaN(spent) ? null : spent
    const finalOrders = ordersWithAds === undefined ? undefined : Number.isNaN(ordersWithAds) ? null : ordersWithAds
    await upsertDailyMutation.mutateAsync([{ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, spend_date: date, budget: null, spent: finalSpent ?? null, orders_with_ads: finalOrders ?? null, total_orders: null }])
    setLocalSpent((prev) => { const next = { ...prev }; delete next[key]; return next })
    setLocalOrdersWithAds((prev) => { const next = { ...prev }; delete next[key]; return next })
    toast.success('Execucao diaria salva')
  }

  const handleAddPlan = async () => {
    if (!newPlan.ads_group_id && !newPlan.product_sku) return toast.error('Selecione um grupo ADS ou SKU')
    let finalSku = newPlan.product_sku
    if (newPlan.ads_group_id) {
      const primary = selectedGroupItems.find((item) => item.is_primary) ?? selectedGroupItems[0]
      if (!primary?.product_sku) return toast.error('Esse grupo ADS precisa ter pelo menos um SKU vinculado')
      finalSku = primary.product_sku
    }
    await upsertWeeklyMutation.mutateAsync({ ...newPlan, product_sku: finalSku, channel: newPlan.marketplace ?? 'GLOBAL', week_start_date: weekStartStr })
    toast.success(isEditing ? 'Planejamento atualizado' : 'Planejamento semanal criado')
    resetPlanForm()
  }

  const handleEditPlan = (row: AdSpendWeeklyGrid) => { setNewPlan({ product_sku: row.product_sku, ads_group_id: row.ads_group_id ?? null, channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, week_start_date: weekStartStr, weekly_budget: row.weekly_budget, orders_with_ads: 0, total_orders: 0 }); setIsAdding(true); setIsEditing(true) }
  const handleSingleDelete = async (row: AdSpendWeeklyGrid) => { if (!confirm(`Deseja excluir todo o planejamento da semana para ${(row.product_name || row.group_code || row.product_sku)} - ${formatMarketplaceLabel(row.marketplace ?? row.channel)}?`)) return; await deleteWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, week_start_date: weekStartStr }); toast.success('Planejamento removido') }
  const handleBatchDelete = async () => { if (selectedForDelete.size === 0) return toast.error('Selecione pelo menos um marketplace para excluir'); if (!confirm(`Deseja excluir o planejamento de ${selectedForDelete.size} marketplace(s)?`)) return; for (const rowId of selectedForDelete) { const row = filteredGrid.find((item) => getRowId(item) === rowId); if (!row) continue; await deleteWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, week_start_date: weekStartStr }) } toast.success(`${selectedForDelete.size} planejamento(s) removido(s)`); setSelectedForDelete(new Set()); setIsDeleting(false) }
  const handleBatchSaveBudgets = async () => { const changed = Object.keys(localWeeklyBudgets); if (changed.length === 0) { setIsEditingMode(false); return } for (const rowId of changed) { const row = filteredGrid.find((item) => getRowId(item) === rowId); if (!row) continue; await upsertWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, week_start_date: weekStartStr, weekly_budget: localWeeklyBudgets[rowId], orders_with_ads: 0, total_orders: 0 }) } toast.success('Orcamentos atualizados'); setLocalWeeklyBudgets({}); setIsEditingMode(false) }
  const handleExportExcel = () => {
    if (filteredGrid.length === 0) return toast.error('Nao ha dados para exportar')
    const weekLabel = `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`
    const sections = filteredGrid.map((row) => {
      const title = `${escapeHtml(row.product_name || row.product_sku)} - ${escapeHtml(formatMarketplaceLabel(row.marketplace ?? row.channel))}`
      const skuLabel = row.member_skus.length > 1 ? row.member_skus.join(' / ') : row.product_sku
      const dayRows = row.days.map((day, idx) => {
        const isForaDaMeta = (day.acos != null && day.acos > 7) || (day.tacos != null && day.tacos > 5) || (day.spent > 0 && day.orders_with_ads === 0);
        const statusLabel = isForaDaMeta ? 'Fora da Meta' : 'Dentro da Meta';
        return `<tr><td style="border:1px solid #cbd5e1;padding:8px 10px;">${DAYS_SHORT[idx]} ${formatDateLabel(day.date)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(day.budget)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(day.spent)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${day.orders_with_ads}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${day.total_orders}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${getAcosDisplay(day.acos, day.spent, day.orders_with_ads)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${getAcosDisplay(day.tacos, day.spent, day.total_orders)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;${isForaDaMeta ? 'color:#ef4444;font-weight:bold;' : 'color:#10b981;font-weight:bold;'}">${statusLabel}</td></tr>`;
      }).join('')
      return `<table style="border-collapse:collapse;width:100%;margin-bottom:24px;font-family:sans-serif;font-size:12px;"><tr><th colspan="8" style="background:#f8fafc;font-size:16px;text-align:left;padding:12px 10px;border:1px solid #cbd5e1;">${title}</th></tr><tr><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>SKUs</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${escapeHtml(skuLabel)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Orcamento semana</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(row.weekly_budget)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Gasto semana</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(row.weekly_spent)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Uso</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatPct(row.weekly_budget > 0 ? (row.weekly_spent / row.weekly_budget) * 100 : 0)}</td></tr><tr><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>ADS semana</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${row.total_orders_with_ads}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Total pedidos</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${row.total_orders}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>ACOS semana</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${getAcosDisplay(row.weekly_acos, row.weekly_spent, row.total_orders_with_ads)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>TACOS semana</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${getAcosDisplay(row.weekly_tacos, row.weekly_spent, row.total_orders)}</td></tr><tr><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Dia</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Orcamento</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Gasto</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">ADS</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Total</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">ACOS</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">TACOS</th><th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Status</th></tr>${dayRows}</table>`
    }).join('')
    const totalsTable = `<table style="border-collapse:collapse;width:100%;margin-top:12px;font-family:sans-serif;font-size:12px;"><tr><th colspan="8" style="background:#0f172a;color:#ffffff;font-size:15px;text-align:left;padding:12px 10px;border:1px solid #0f172a;">Resumo da semana</th></tr><tr><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Orcamento total</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(weeklyTotals.budget)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Gasto total</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(weeklyTotals.spent)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Uso medio</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatPct(weeklyTotals.budget > 0 ? (weeklyTotals.spent / weeklyTotals.budget) * 100 : 0)}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>ADS / Total / ACOS / TACOS</strong></td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${weeklyTotals.ordersWithAds} / ${weeklyTotals.totalOrders} | ${getAcosDisplay(weeklyTotals.acos, weeklyTotals.spent, weeklyTotals.ordersWithAds)} | ${getAcosDisplay(weeklyTotals.tacos, weeklyTotals.spent, weeklyTotals.totalOrders)}</td></tr></table>`
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8" /><meta name="ProgId" content="Excel.Sheet" /><meta name="Generator" content="Pareto ADS" /></head><body><table style="border-collapse:collapse;width:100%;margin-bottom:20px;font-family:sans-serif;"><tr><td style="font-size:22px;font-weight:700;padding:8px 0;">ADS - Planejamento semanal</td></tr><tr><td style="font-size:12px;color:#475569;padding-bottom:8px;">Semana: ${weekLabel}</td></tr></table>${totalsTable}<div style="height:16px;"></div>${sections}</body></html>`
    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = `ads-semana-${weekStartStr}-marketplaces.xls`; document.body.appendChild(link); link.click(); document.body.removeChild(link); window.URL.revokeObjectURL(url)
    toast.success('Planilha exportada')
  }

  const renderExpandedDay = (row: AdSpendWeeklyGrid, day: AdSpendDailyGrid, idx: number) => {
    const key = getDailyKey(row, day.date)
    const displaySpent = localSpent[key] !== undefined ? localSpent[key] : day.spent
    const displayOrders = localOrdersWithAds[key] !== undefined ? localOrdersWithAds[key] : day.orders_with_ads
    const isChanged = localSpent[key] !== undefined || localOrdersWithAds[key] !== undefined
    const isOverBudget = displaySpent > day.budget
    const displayAcos = getAcosDisplay(day.acos, displaySpent, displayOrders)
    const displayTacos = getAcosDisplay(day.tacos, displaySpent, day.total_orders)
    return <div key={day.date} className={cn('grid grid-cols-[110px_140px_140px_140px_120px_120px_1fr] items-center gap-4 border-b px-4 py-3 last:border-b-0', isOverBudget ? 'border-rose-100 bg-rose-50/30' : 'border-slate-100')}><div><div className="text-xs font-bold uppercase tracking-wide text-slate-700">{DAYS_SHORT[idx]}</div><div className="text-xs text-slate-500">{mounted ? new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '--/--'}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Gasto</div><input type="number" step="0.01" value={displaySpent ?? ''} onChange={(e) => setLocalSpent((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseFloat(e.target.value) }))} onBlur={() => saveDailyExecution(row, day.date)} className={cn('h-9 w-full rounded-md border px-2 text-right text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-400', isOverBudget ? 'border-rose-200 bg-white text-rose-600' : isChanged ? 'border-orange-200 bg-white text-orange-600' : 'border-slate-200 bg-white text-slate-700')} /></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Ads</div><input type="number" value={displayOrders ?? ''} onChange={(e) => setLocalOrdersWithAds((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseInt(e.target.value) }))} onBlur={() => saveDailyExecution(row, day.date)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-right text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-400" placeholder="0" /></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{day.total_orders}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">ACOS</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{displayAcos}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">TACOS</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{displayTacos}</div></div><div className={cn('text-xs', isOverBudget ? 'text-rose-600' : 'text-slate-500')}>Orcamento do dia: {formatCurrency(day.budget)}</div></div>
  }

  if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-orange-500" /></div>
  return <div className="space-y-4">
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white" onClick={() => setCurrentMonday((prev) => { const next = new Date(prev); next.setDate(next.getDate() - 7); return next })}><ChevronLeft className="h-4 w-4" /></Button>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#f0f0f0] shadow-sm">
                <span className="text-[11px] font-bold tracking-tight text-[#171717] min-w-[140px] text-center">
                  {mounted ? `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}` : '...'}
                </span>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white" onClick={() => setCurrentMonday((prev) => { const next = new Date(prev); next.setDate(next.getDate() + 7); return next })}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#999999] group-focus-within:text-[#0a72ef] transition-colors" />
            <input 
                type="text" 
                placeholder="Search product, marketplace or SKU..." 
                value={selectedProduct} 
                onChange={(e) => setSelectedProduct(e.target.value)} 
                className="h-9 w-full sm:w-[320px] pl-9 pr-4 py-2 bg-white border border-[#f0f0f0] rounded-lg text-xs font-medium focus:ring-1 focus:ring-[#0a72ef] transition-all" 
            />
            {selectedProduct && (
              <button 
                onClick={() => setSelectedProduct('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#999999] hover:text-[#171717]"
              >
                CLEAR
              </button>
            )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {filteredGrid.length > 0 && !isDeleting && !isEditingMode && (
            <>
                <Button variant="outline" size="sm" onClick={handleExportExcel}>Exportar Excel</Button>
                <Button variant="outline" size="sm" onClick={() => setIsEditingMode(true)}>Editar orcamentos</Button>
                <Button variant="outline" size="sm" onClick={() => setIsDeleting(true)}>Excluir</Button>
            </>
        )}
        {isEditingMode && (
            <>
                <Button size="sm" onClick={handleBatchSaveBudgets} disabled={Object.keys(localWeeklyBudgets).length === 0 || upsertWeeklyMutation.isPending} className="bg-orange-500 text-white hover:bg-orange-600">
                    {upsertWeeklyMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                    Salvar orcamentos
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setIsEditingMode(false); setLocalWeeklyBudgets({}) }}>Cancelar</Button>
            </>
        )}
        {isDeleting && (
            <>
                <Button size="sm" onClick={handleBatchDelete} disabled={selectedForDelete.size === 0 || deleteWeeklyMutation.isPending} className="bg-red-500 text-white hover:bg-red-600">
                    {deleteWeeklyMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                    Excluir ({selectedForDelete.size})
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setSelectedForDelete(new Set()); setIsDeleting(false) }}>Cancelar</Button>
            </>
        )}
        <Button onClick={() => { if (isAdding) resetPlanForm(); else setIsAdding(true) }} variant={isAdding ? 'ghost' : 'default'} className={cn(isAdding ? 'text-slate-600' : 'bg-orange-500 hover:bg-orange-600')} size="sm">
            {isAdding ? 'Cancelar' : 'Novo planejamento'}
        </Button>
      </div>
    </div>
    {isAdding && <div className="flex flex-wrap items-end gap-4 rounded-xl border border-orange-100 bg-orange-50/60 p-4"><div className="flex flex-col space-y-1"><label className="px-1 text-xs font-bold uppercase text-slate-500">Grupo ou Produto</label><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" aria-expanded={open} className="h-9 w-[350px] justify-between text-left font-normal truncate">{newPlan.ads_group_id ? adsGroups.find((group) => group.id === newPlan.ads_group_id)?.name || 'Grupo selecionado' : newPlan.product_sku ? catalog.find(item => item.product_sku === newPlan.product_sku)?.erp_name || newPlan.product_sku : 'Selecionar grupo ou SKU...'}</Button></PopoverTrigger><PopoverContent className="w-[350px] p-0" side="bottom" align="start" avoidCollisions={false}><Command><CommandInput placeholder="Buscar por nome ou SKU..." /><CommandList><CommandEmpty>Nenhum resultado encontrado.</CommandEmpty><CommandGroup heading="Grupos Comerciais">{adsGroups.map((group) => <CommandItem key={`group-${group.id}`} value={`group ${group.code} ${group.name}`} onSelect={() => { setNewPlan((prev) => ({ ...prev, ads_group_id: group.id, product_sku: '' })); setOpen(false) }}><Check className={cn('mr-2 h-4 w-4', newPlan.ads_group_id === group.id ? 'opacity-100' : 'opacity-0')} /><span className="font-medium truncate">{group.name}</span></CommandItem>)}</CommandGroup><CommandGroup heading="Produtos Individuais (SKUs)">{catalog.map((item) => <CommandItem key={`sku-${item.product_sku}`} value={`sku ${item.product_sku} ${item.erp_name}`} onSelect={() => { setNewPlan((prev) => ({ ...prev, ads_group_id: null, product_sku: item.product_sku })); setOpen(false) }}><Check className={cn('mr-2 h-4 w-4', newPlan.product_sku === item.product_sku ? 'opacity-100' : 'opacity-0')} /><div className="flex flex-col overflow-hidden"><span className="font-medium truncate">{item.erp_name}</span><span className="text-[10px] text-slate-500">{item.product_sku}</span></div></CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>{newPlan.ads_group_id && selectedGroupItems.length > 0 && <p className="px-1 text-[11px] text-slate-500">SKUs do grupo: {selectedGroupItems.map((item) => item.product_sku).join(', ')}</p>}</div><div className="flex flex-col space-y-1"><label className="px-1 text-xs font-bold uppercase text-slate-500">Marketplace</label><Select value={newPlan.marketplace ?? 'ML'} onValueChange={(value) => setNewPlan((prev) => ({ ...prev, marketplace: value, channel: value }))}><SelectTrigger className="h-9 w-[180px] bg-white"><SelectValue placeholder="Selecione o marketplace" /></SelectTrigger><SelectContent>{MARKETPLACE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div><div className="flex flex-col space-y-1"><label className="px-1 text-xs font-bold uppercase text-slate-500">Orcamento semanal (R$)</label><Input type="number" placeholder="Ex: 700" value={newPlan.weekly_budget || ''} onChange={(e) => setNewPlan((prev) => ({ ...prev, weekly_budget: parseFloat(e.target.value) || 0 }))} className="h-9 w-32" /></div><Button onClick={handleAddPlan} disabled={upsertWeeklyMutation.isPending || (!newPlan.ads_group_id && !newPlan.product_sku) || newPlan.weekly_budget <= 0} className="bg-emerald-600 hover:bg-emerald-700">{upsertWeeklyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{isEditing ? 'Salvar' : 'Confirmar planejamento'}</Button>{(adsGroups.length === 0 && catalog.length === 0) && <p className="text-sm text-slate-500">Nenhum produto ou grupo encontrado no sistema.</p>}</div>}
    <div className="overflow-x-auto rounded-xl border border-[#f0f0f0] bg-white">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-[#fafafa]">
            <th className="px-6 py-4 text-left text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0] w-[35%]">Produto / SKU</th>
            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Orcamento</th>
            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Gasto</th>
            <th className="px-4 py-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Uso</th>
            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Ads</th>
            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Total</th>
            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">ACOS semana</th>
            <th className="px-4 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">TACOS semana</th>
            <th className="px-6 py-4 text-right text-[10px] font-bold uppercase tracking-[0.2em] text-[#999999] border-b border-[#f0f0f0]">Acoes</th>
          </tr>
        </thead>

        <tbody>
          {groupedProducts.flatMap((group) => {
            const productBudgetUsage = group.weekly_budget > 0 ? (group.weekly_spent / group.weekly_budget) * 100 : 0
            const isProductExpanded = expandedProductId === group.id
            
            const mainRow = (
              <tr key={group.id} className="group hover:bg-[#fafafa] transition-colors">
                <td className="px-6 py-4 border-b border-[#f0f0f0]">
                  <button 
                    type="button" 
                    onClick={() => setExpandedProductId((prev) => prev === group.id ? null : group.id)} 
                    className="flex w-full items-start gap-4 text-left"
                  >
                    <span className="mt-1 text-[#999999] group-hover:text-[#171717] transition-colors">
                      {isProductExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold text-[#171717] leading-tight group-hover:text-[#0a72ef] transition-colors">{group.product_name || 'Produto sem nome'}</span>
                      <span className="text-[10px] font-medium text-[#999999] tracking-wider uppercase">
                        {group.marketplaces.length} MKTPS | {group.member_skus.length > 1 ? group.member_skus.join(' / ') : group.product_sku}
                      </span>
                    </div>
                  </button>
                </td>
                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                  <span className="text-xs font-bold text-[#666666] tracking-tight">{formatCurrency(group.weekly_budget)}</span>
                </td>
                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                  <span className="text-xs font-bold text-[#171717] tracking-tight">{formatCurrency(group.weekly_spent)}</span>
                </td>
                <td className="px-4 py-4 text-center border-b border-[#f0f0f0]">
                  <span className={cn(
                    'inline-flex px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight',
                    productBudgetUsage >= 100 ? 'bg-rose-50 text-rose-600' : productBudgetUsage >= 85 ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                  )}>
                    {formatPct(productBudgetUsage)}
                  </span>
                </td>
                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                  <span className="text-xs font-bold text-[#171717] tracking-tighter">{group.total_orders_with_ads}</span>
                </td>
                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                  <span className="text-xs font-bold text-[#171717] tracking-tighter">{group.total_orders}</span>
                </td>
                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-xs font-black text-[#0a72ef]">{formatOptionalPct(group.weekly_acos)}</span>
                    <span className="text-[8px] font-bold uppercase text-[#999999] tracking-widest">ACOS</span>
                  </div>
                </td>
                <td className="px-4 py-4 text-right border-b border-[#f0f0f0]">
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-xs font-black text-[#de1d8d]">{formatOptionalPct(group.weekly_tacos)}</span>
                    <span className="text-[8px] font-bold uppercase text-[#999999] tracking-widest">TACOS</span>
                  </div>
                </td>
                <td className="px-6 py-4 text-right border-b border-[#f0f0f0]">
                   <span className={cn(
                     "text-[9px] font-bold uppercase tracking-widest transition-all px-2 py-1 rounded",
                     isProductExpanded ? "bg-[#171717] text-white" : "text-[#999999] group-hover:text-[#171717]"
                   )}>
                     {isProductExpanded ? 'FECHAR' : 'DETALHES'}
                   </span>
                </td>
              </tr>
            )

            if (!isProductExpanded) return [mainRow]

            const detailRow = (
              <tr key={`${group.id}-details`} className="bg-[#fafafa]/50">
                <td colSpan={9} className="px-6 py-4">
                  <div className="overflow-hidden rounded-xl border border-[#f0f0f0] bg-white shadow-sm">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-[#fafafa]/50 border-b border-[#f0f0f0]">
                          <th className="px-4 py-3 text-left text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Marketplace</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Orcamento</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Gasto</th>
                          <th className="px-4 py-3 text-center text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Uso</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Ads</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Total</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">ACOS</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">TACOS</th>
                          <th className="px-4 py-3 text-right text-[9px] font-bold uppercase tracking-[0.2em] text-[#999999]">Acoes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.marketplaces.map((row) => {
                          const rowId = getRowId(row)
                          const expanded = expandedMarketplaceIds.has(rowId)
                          const rowBudgetUsage = row.weekly_budget > 0 ? (row.weekly_spent / row.weekly_budget) * 100 : 0
                          
                          const marketplaceRow = (
                            <tr key={rowId} className="group hover:bg-[#fafafa] transition-colors border-b border-[#f0f0f0] last:border-0">
                              <td className="px-4 py-3">
                                <button type="button" onClick={() => toggleMarketplaceExpanded(rowId)} className="flex items-start gap-3 text-left">
                                  <span className="mt-0.5 text-[#999999]">{expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}</span>
                                  <div className="flex flex-col">
                                    <span className="text-xs font-bold text-[#171717]">{formatMarketplaceLabel(row.marketplace ?? row.channel)}</span>
                                    <span className="text-[9px] font-medium text-[#999999] uppercase tracking-tighter">Daily Execution</span>
                                  </div>
                                </button>
                              </td>
                              <td className="px-4 py-3 text-right">
                                {isEditingMode ? (
                                  <Input 
                                    type="number" 
                                    value={localWeeklyBudgets[rowId] ?? row.weekly_budget} 
                                    onChange={(e) => setLocalWeeklyBudgets((prev) => ({ ...prev, [rowId]: parseFloat(e.target.value) || 0 }))} 
                                    className="h-7 w-24 border-[#0a72ef]/20 text-right text-xs font-bold focus:ring-[#0a72ef]" 
                                  />
                                ) : (
                                  <span className="text-xs font-bold text-[#666666]">{formatCurrency(row.weekly_budget)}</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <span className="text-xs font-bold text-[#171717]">{formatCurrency(row.weekly_spent)}</span>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className={cn(
                                  'inline-flex px-1.5 py-0.5 rounded text-[9px] font-black',
                                  rowBudgetUsage >= 100 ? 'bg-rose-50 text-rose-600' : 'bg-[#fafafa] text-[#666666]'
                                )}>
                                  {formatPct(rowBudgetUsage)}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right text-xs font-bold text-[#171717]">{row.total_orders_with_ads}</td>
                              <td className="px-4 py-3 text-right text-xs font-bold text-[#171717]">{row.total_orders}</td>
                              <td className="px-4 py-3 text-right text-xs font-black text-[#0a72ef]">{getAcosDisplay(row.weekly_acos, row.weekly_spent, row.total_orders_with_ads)}</td>
                              <td className="px-4 py-3 text-right text-xs font-black text-[#de1d8d]">{getAcosDisplay(row.weekly_tacos, row.weekly_spent, row.total_orders)}</td>
                              <td className="px-4 py-3 text-right">
                                {isDeleting ? (
                                  <button type="button" onClick={() => toggleDeleteSelection(rowId)} className={cn('inline-flex h-5 w-5 items-center justify-center rounded border transition-colors', selectedForDelete.has(rowId) ? 'border-red-500 bg-red-500 text-white' : 'border-[#999999] bg-white')}><Check className="h-3 w-3" /></button>
                                ) : (
                                  <div className="flex justify-end gap-1">
                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleEditPlan(row)}><Pencil className="h-3 w-3 text-[#999999]" /></Button>
                                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => void handleSingleDelete(row)}><Trash2 className="h-3 w-3 text-[#ff5b4f]" /></Button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )

                          if (!expanded) return [marketplaceRow]

                          const dailyRow = (
                            <tr key={`${rowId}-daily`} className="bg-[#fafafa]/30">
                              <td colSpan={9} className="px-4 py-3">
                                <div className="rounded-lg border border-[#ebebeb] bg-white overflow-hidden">
                                  <div className="grid grid-cols-[100px_1fr_1fr_1fr_1fr_1fr_1.5fr] gap-4 bg-[#fafafa] px-4 py-2 text-[9px] font-bold uppercase tracking-widest text-[#999999] border-b border-[#ebebeb]">
                                    <div>Dia</div>
                                    <div className="text-right">Gasto</div>
                                    <div className="text-right">Ads</div>
                                    <div className="text-right">Total</div>
                                    <div className="text-right">ACOS</div>
                                    <div className="text-right">TACOS</div>
                                    <div className="text-right">Orcamento</div>
                                  </div>
                                  <div className="divide-y divide-[#f5f5f5]">
                                    {row.days.map((day, dIdx) => renderExpandedDay(row, day, dIdx))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )

                          return [marketplaceRow, dailyRow]
                        })}
                      </tbody>
                    </table>
                  </div>
                </td>
              </tr>
            )

            return [mainRow, detailRow]
          })}
        </tbody>
        <tfoot>
          <tr className="bg-[#171717] border-t border-[#171717]">
            <td className="px-6 py-5 text-[10px] font-black uppercase tracking-[0.3em] text-white">Totais da Semana</td>
            <td className="px-4 py-5 text-right text-xs font-black text-white/70">{formatCurrency(weeklyTotals.budget)}</td>
            <td className="px-4 py-5 text-right text-xs font-black text-white">{formatCurrency(weeklyTotals.spent)}</td>
            <td className="px-4 py-5 text-center">
              <span className={cn(
                "inline-flex px-2 py-0.5 rounded text-[10px] font-black tracking-tighter",
                (weeklyTotals.spent / weeklyTotals.budget) >= 1 ? "bg-rose-500 text-white" : "bg-white text-[#171717]"
              )}>
                {formatPct(weeklyTotals.budget > 0 ? (weeklyTotals.spent / weeklyTotals.budget) * 100 : 0)}
              </span>
            </td>
            <td className="px-4 py-5 text-right text-xs font-black text-white">{weeklyTotals.ordersWithAds}</td>
            <td className="px-4 py-5 text-right text-xs font-black text-white">{weeklyTotals.totalOrders}</td>
            <td className="px-4 py-5 text-right text-xs font-black text-[#60a5fa]">{formatOptionalPct(weeklyTotals.acos)}</td>
            <td className="px-4 py-5 text-right text-xs font-black text-[#f472b6]">{formatOptionalPct(weeklyTotals.tacos)}</td>
            <td className="px-6 py-5"></td>
          </tr>
        </tfoot>

      </table>
    </div>
    {groupedProducts.length === 0 && <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-12 text-center text-slate-500"><Calendar className="mb-3 h-8 w-8 text-slate-300" /><p className="font-semibold text-slate-600">Nenhum planejamento semanal</p><p className="mt-1 max-w-sm text-sm">Adicione um novo planejamento para que os produtos aparecam na mesa principal da semana.</p></div>}
  </div>
}
