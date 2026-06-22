'use client'
import { useEffect, useMemo, useState, useRef } from 'react'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Loader2, Pencil, Search, Trash2, Store, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useAdsWeeklyGrid, useDeleteAdsWeekly, useUpsertAdsSpend, useUpsertAdsWeekly, useAdsGroups, useAdsGroupItems, useCreateAdsGroup, useAddAdsGroupItem, useDeleteAdsGroup, type AdSpendDailyGrid, type AdSpendWeeklyCreate, type AdSpendWeeklyGrid } from '@/hooks/use-ads'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog'
import { useProductProfileCatalog } from '@/hooks/use-product-profile'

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
const getProductGroupKey = (row: AdSpendWeeklyGrid) => row.ads_group_id ? `group-${row.ads_group_id}-sku-${row.product_sku.trim()}` : `sku-${row.product_sku.trim()}`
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
  const [budgetTypeOpen, setBudgetTypeOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const budgetTypeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
      if (budgetTypeRef.current && !budgetTypeRef.current.contains(event.target as Node)) {
        setBudgetTypeOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])
  const [addingMktGroupId, setAddingMktGroupId] = useState<string | null>(null)
  const [expandedProducts, setExpandedProducts] = useState<Set<string>>(new Set())
  const [activeMarketplaces, setActiveMarketplaces] = useState<Record<string, string>>({})
  const [isDeleting, setIsDeleting] = useState(false)
  const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set())
  const [isEditingMode, setIsEditingMode] = useState(false)
  const [localSpent, setLocalSpent] = useState<Record<string, number>>({})
  const [localOrdersWithAds, setLocalOrdersWithAds] = useState<Record<string, number>>({})
  const [localDailyBudgets, setLocalDailyBudgets] = useState<Record<string, number>>({})
  const [localWeeklyBudgets, setLocalWeeklyBudgets] = useState<Record<string, number>>({})
  const [newPlan, setNewPlan] = useState<AdSpendWeeklyCreate>({ product_sku: '', ads_group_id: null, channel: 'GLOBAL', marketplace: 'SHOPEE', week_start_date: formatDate(getMonday(new Date())), ads_category: 'DIARIO', orders_with_ads: 0, total_orders: 0 })
  useEffect(() => setMounted(true), [])

  const weekStartStr = formatDate(currentMonday)
  const weekEnd = useMemo(() => { const end = new Date(currentMonday); end.setDate(end.getDate() + 6); return end }, [currentMonday])
  const { data: grid = [], isLoading } = useAdsWeeklyGrid(weekStartStr)
  const { data: adsGroups = [] } = useAdsGroups()
  const { data: catalog = [] } = useProductProfileCatalog()
  const { data: selectedGroupItems = [] } = useAdsGroupItems(newPlan.ads_group_id)
  const upsertWeeklyMutation = useUpsertAdsWeekly()
  const upsertDailyMutation = useUpsertAdsSpend()
  const createGroupMutation = useCreateAdsGroup()
  const addGroupItemMutation = useAddAdsGroupItem()
  const deleteWeeklyMutation = useDeleteAdsWeekly()
  const deleteGroupMutation = useDeleteAdsGroup()
  const [createGroupOpen, setCreateGroupOpen] = useState(false)
  const [nameCampaignOpen, setNameCampaignOpen] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupSkus, setNewGroupSkus] = useState<string[]>([])
  const [newGroupIds, setNewGroupIds] = useState<number[]>([])
  const [activeTab, setActiveTab] = useState<string>('DIARIO')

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
      const catalogItem = catalog.find(c => c.product_sku === row.product_sku)
      let productName = catalogItem ? catalogItem.erp_name : (row.product_name || row.product_sku)
      map.set(key, { id: key, product_name: productName, product_sku: row.product_sku, member_skus: [...(row.member_skus ?? [])], weekly_budget: row.weekly_budget, weekly_spent: row.weekly_spent, total_orders_with_ads: row.total_orders_with_ads, total_orders: row.total_orders, marketplaces: [row], _adsRevenue: adsRevenue, _totalRevenue: totalRevenue })
    })
    
    // Convert to array and filter by activeTab
    return Array.from(map.values())
      .filter((group) => {
        // Find the dominant category for this group based on its marketplaces
        const isCampanha = group.marketplaces.some(m => m.ads_category === 'CAMPANHA');
        if (activeTab === 'DIARIO') return !isCampanha;
        return group.id.startsWith(`group-${activeTab}-sku-`);
      })
      .map((group) => ({
      ...group,
      marketplaces: [...group.marketplaces].sort((a, b) => formatMarketplaceLabel(a.marketplace ?? a.channel).localeCompare(formatMarketplaceLabel(b.marketplace ?? b.channel), 'pt-BR')),
      weekly_acos: group._adsRevenue > 0 ? (group.weekly_spent / group._adsRevenue) * 100 : undefined,
      weekly_tacos: group._totalRevenue > 0 ? (group.weekly_spent / group._totalRevenue) * 100 : undefined
    }))
  }, [filteredGrid, activeTab, catalog])

  const catalogGroups = useMemo(() => {
    const map = new Map<number, { id: number, name: string, code?: string }>()
    catalog.forEach(item => {
      if (item.product_group_id && item.product_group_name) {
        if (!map.has(item.product_group_id)) {
          map.set(item.product_group_id, { id: item.product_group_id, name: item.product_group_name, code: item.product_group_code || undefined })
        }
      }
    })
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [catalog])

  const combinedGroups = useMemo(() => {
    return [...adsGroups].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [adsGroups])

  const campaignTabs = useMemo(() => {
    const map = new Map<number, string>()
    grid.forEach(row => {
      if (row.ads_category === 'CAMPANHA' && row.ads_group_id) {
        if (!map.has(row.ads_group_id)) {
          const groupName = adsGroups.find(g => g.id === row.ads_group_id)?.name || `Campanha ${row.ads_group_id}`
          map.set(row.ads_group_id, groupName)
        }
      }
    })
    return Array.from(map.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [grid, adsGroups])

  const weeklyTotals = useMemo(() => {
    let budget = 0, spent = 0, ordersWithAds = 0, totalOrders = 0, adsRevenue = 0, totalRevenue = 0
    groupedProducts.forEach((row) => {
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
  }, [groupedProducts])

  const resetPlanForm = () => { setNewPlan({ product_sku: '', ads_group_id: null, channel: 'GLOBAL', marketplace: 'SHOPEE', week_start_date: weekStartStr, ads_category: 'DIARIO', orders_with_ads: 0, total_orders: 0 }); setNewGroupSkus([]); setNewGroupIds([]); setIsAdding(false); setIsEditing(false) }
  const toggleProduct = (id: string) => {
      setExpandedProducts(prev => {
          const next = new Set(prev)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
      })
  }
  const selectMarketplace = (groupId: string, mktId: string) => {
      setActiveMarketplaces(prev => ({ ...prev, [groupId]: mktId }))
  }
  const toggleDeleteSelection = (rowId: string) => setSelectedForDelete((prev) => {
    const next = new Set(prev);
    if (next.has(rowId)) {
      next.delete(rowId);
    } else {
      next.add(rowId);
    }
    return next;
  })

  const handleDeleteGroup = async (groupId: number, name: string) => {
    if (!confirm(`Deseja excluir a campanha "${name}"? Todos os produtos e metas de planejamento desta campanha serão removidos.`)) return
    try {
      await deleteGroupMutation.mutateAsync(groupId)
      toast.success('Campanha excluída com sucesso!')
      if (activeTab === String(groupId)) {
        setActiveTab('DIARIO')
      }
    } catch (e) {
      toast.error('Erro ao excluir campanha')
    }
  }

  const handleProductGroupDelete = async (group: GroupedProductRow) => {
    if (!confirm(`Deseja excluir todo o planejamento da semana de todos os marketplaces para "${group.product_name || group.product_sku}"?`)) return
    try {
      for (const m of group.marketplaces) {
        await deleteWeeklyMutation.mutateAsync({
          ads_group_id: m.ads_group_id ?? null,
          product_sku: m.product_sku.trim(),
          channel: m.marketplace ?? m.channel,
          week_start_date: weekStartStr
        })
      }
      toast.success('Planejamento do produto removido em todos os marketplaces')
    } catch {
      toast.error('Erro ao excluir planejamento do produto')
    }
  }

  const saveDailyExecution = async (row: AdSpendWeeklyGrid, date: string) => {
    const key = getDailyKey(row, date)
    const spent = localSpent[key]
    const ordersWithAds = localOrdersWithAds[key]
    const budget = localDailyBudgets[key]
    if (spent === undefined && ordersWithAds === undefined && budget === undefined) return
    const finalSpent = spent === undefined ? undefined : Number.isNaN(spent) ? null : spent
    const finalOrders = ordersWithAds === undefined ? undefined : Number.isNaN(ordersWithAds) ? null : ordersWithAds
    const finalBudget = budget === undefined ? undefined : Number.isNaN(budget) ? null : budget
    await upsertDailyMutation.mutateAsync([{ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, ads_category: row.ads_category || 'DIARIO', spend_date: date, budget: finalBudget ?? undefined, spent: finalSpent ?? null, orders_with_ads: finalOrders ?? null, total_orders: null }])
    setLocalSpent((prev) => { const next = { ...prev }; delete next[key]; return next })
    setLocalOrdersWithAds((prev) => { const next = { ...prev }; delete next[key]; return next })
    setLocalDailyBudgets((prev) => { const next = { ...prev }; delete next[key]; return next })
    toast.success('Execucao diaria salva')
  }

  const handleAddPlan = async () => {
    if (!newPlan.ads_group_id && !newPlan.product_sku) return toast.error('Selecione um grupo ADS ou SKU')
    let finalSku = newPlan.product_sku
    if (newPlan.ads_group_id) {
      const primary = selectedGroupItems.find((item) => item.is_primary) ?? selectedGroupItems[0]
      let skuStr: string | undefined = primary?.product_sku
      if (!skuStr) return toast.error('Esse grupo precisa ter pelo menos um SKU vinculado')
      finalSku = skuStr
    }
    
    await upsertDailyMutation.mutateAsync([{ ads_group_id: newPlan.ads_group_id ?? null, product_sku: finalSku.trim(), channel: newPlan.marketplace ?? newPlan.channel, marketplace: newPlan.marketplace ?? newPlan.channel, ads_category: newPlan.ads_category || 'DIARIO', spend_date: weekStartStr, budget: null, spent: null, orders_with_ads: null, total_orders: null }])
    toast.success('Planejamento adicionado à mesa')
    resetPlanForm()
  }

  const handleAddPlanClick = async () => {
    if (newPlan.ads_category === 'CAMPANHA') {
      let skusToGroup: string[] = [...newGroupSkus];
      if (newGroupIds.length > 0) {
        newGroupIds.forEach(groupId => {
          const group = adsGroups.find(g => g.id === groupId);
          if (group) {
            // A safer approach: extract member SKUs from the grid for the selected group IDs.
            const gridRow = grid.find((r: AdSpendWeeklyGrid) => r.ads_group_id === groupId);
            if (gridRow && gridRow.member_skus) {
              skusToGroup = [...skusToGroup, ...gridRow.member_skus];
            } else if (gridRow) {
              skusToGroup.push(gridRow.product_sku);
            } else if (selectedGroupItems.length > 0 && newPlan.ads_group_id === groupId) {
              skusToGroup = [...skusToGroup, ...selectedGroupItems.map(i => i.product_sku)];
            }
          }
        });
      }
      
      const uniqueSkus = Array.from(new Set(skusToGroup));
      
      if (uniqueSkus.length > 0) {
        setNewGroupSkus(uniqueSkus);
        setNameCampaignOpen(true);
      } else {
        toast.error('Não foi possível identificar os SKUs selecionados.');
      }
    } else {
      handleAddPlan()
    }
  }

  const handleAddMarketplaceToGroup = async (group: GroupedProductRow, mkt: string) => {
    const isGroup = group.id.startsWith('group-')
    const groupId = isGroup ? group.id.replace('group-', '') : null
    
    if (group.marketplaces.some(m => (m.marketplace ?? m.channel) === mkt)) {
      return toast.error('Marketplace ja existe nesse produto')
    }

    await upsertDailyMutation.mutateAsync([{ 
      ads_group_id: groupId ? parseInt(groupId, 10) : null, 
      product_sku: group.product_sku.trim(), 
      channel: mkt, 
      marketplace: mkt, 
      ads_category: group.marketplaces[0]?.ads_category || 'DIARIO', 
      spend_date: weekStartStr, 
      budget: null, 
      spent: null, 
      orders_with_ads: null, 
      total_orders: null 
    }])
    toast.success(`Marketplace adicionado`)
    selectMarketplace(group.id, mkt)
  }

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return toast.error('Digite um nome para a campanha')
    if (newGroupSkus.length === 0) return toast.error('Selecione pelo menos um SKU')
    try {
      const group = await createGroupMutation.mutateAsync({ code: newGroupName.trim().toUpperCase().replace(/\s+/g, '_'), name: newGroupName.trim(), allocation_rule: 'equal_split' })
      for (const sku of newGroupSkus) {
        await addGroupItemMutation.mutateAsync({ groupId: group.id, payload: { product_sku: sku, is_primary: sku === newGroupSkus[0] } })
      }
      setCreateGroupOpen(false)
      setNewGroupName('')
      setNewGroupSkus([])
      toast.success('Campanha criada com sucesso!')
      setNewPlan((prev) => ({ ...prev, ads_group_id: group.id, product_sku: '' }))
    } catch (e) {
      toast.error('Erro ao criar campanha')
    }
  }

  const handleCreateGroupAndAdd = async () => {
    if (!newGroupName.trim()) return toast.error('Digite um nome para a campanha')
    if (newGroupSkus.length === 0) return toast.error('Selecione pelo menos um SKU')
    try {
      const group = await createGroupMutation.mutateAsync({ code: newGroupName.trim().toUpperCase().replace(/\s+/g, '_'), name: newGroupName.trim(), allocation_rule: 'equal_split' })
      for (const sku of newGroupSkus) {
        await addGroupItemMutation.mutateAsync({ groupId: group.id, payload: { product_sku: sku, is_primary: sku === newGroupSkus[0] } })
      }
      setNameCampaignOpen(false)
      setNewGroupName('')
      
      for (const sku of newGroupSkus) {
        await upsertWeeklyMutation.mutateAsync({
          ads_group_id: group.id, 
          product_sku: sku, 
          channel: newPlan.marketplace ?? newPlan.channel, 
          marketplace: newPlan.marketplace ?? newPlan.channel, 
          ads_category: 'CAMPANHA', 
          week_start_date: weekStartStr, 
          orders_with_ads: 0, 
          total_orders: 0 
        })
      }
      toast.success('Campanha criada e adicionada à mesa!')
      resetPlanForm()
    } catch (e) {
      toast.error('Erro ao criar campanha')
    }
  }

  const handleEditPlan = (row: AdSpendWeeklyGrid) => { setNewPlan({ product_sku: row.product_sku, ads_group_id: row.ads_group_id ?? null, channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, week_start_date: weekStartStr, weekly_budget: row.weekly_budget, orders_with_ads: 0, total_orders: 0 }); setIsAdding(true); setIsEditing(true) }
  const handleSingleDelete = async (row: AdSpendWeeklyGrid) => { if (!confirm(`Deseja excluir todo o planejamento da semana para ${(row.product_name || row.group_code || row.product_sku)} - ${formatMarketplaceLabel(row.marketplace ?? row.channel)}?`)) return; await deleteWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, week_start_date: weekStartStr }); toast.success('Planejamento removido') }
  const handleBatchDelete = async () => { if (selectedForDelete.size === 0) return toast.error('Selecione pelo menos um marketplace para excluir'); if (!confirm(`Deseja excluir o planejamento de ${selectedForDelete.size} marketplace(s)?`)) return; for (const rowId of selectedForDelete) { const row = filteredGrid.find((item) => getRowId(item) === rowId); if (!row) continue; await deleteWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, week_start_date: weekStartStr }) } toast.success(`${selectedForDelete.size} planejamento(s) removido(s)`); setSelectedForDelete(new Set()); setIsDeleting(false) }
  const handleBatchSaveBudgets = async () => { const changed = Object.keys(localWeeklyBudgets); if (changed.length === 0) { setIsEditingMode(false); return } for (const rowId of changed) { const row = filteredGrid.find((item) => getRowId(item) === rowId); if (!row) continue; await upsertWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, week_start_date: weekStartStr, weekly_budget: localWeeklyBudgets[rowId], orders_with_ads: 0, total_orders: 0 }) } toast.success('Orcamentos atualizados'); setLocalWeeklyBudgets({}); setIsEditingMode(false) }
  const handleExportExcel = () => {
    const activeData = filteredGrid.filter(row => {
      const isCampanha = row.ads_category === 'CAMPANHA';
      if (activeTab === 'DIARIO') return !isCampanha;
      return String(row.ads_group_id) === activeTab;
    });
    if (activeData.length === 0) return toast.error('Nao ha dados para exportar')
    const weekLabel = `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`
    const sections = activeData.map((row) => {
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
    const displayBudget = localDailyBudgets[key] !== undefined ? localDailyBudgets[key] : day.budget
    const isOverBudget = displaySpent > displayBudget
    const displayAcos = getAcosDisplay(day.acos, displaySpent, displayOrders)
    const displayTacos = getAcosDisplay(day.tacos, displaySpent, day.total_orders)
    return <div key={day.date} className={cn('grid grid-cols-[110px_140px_140px_140px_140px_120px_120px] items-center gap-4 border-b px-4 py-3 last:border-b-0', isOverBudget ? 'border-rose-100 bg-rose-50/30' : 'border-slate-100')}><div><div className="text-xs font-bold uppercase tracking-wide text-slate-700">{DAYS_SHORT[idx]}</div><div className="text-xs text-slate-500">{mounted ? new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '--/--'}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Orçamento</div><input type="number" step="0.01" value={displayBudget ?? ''} onChange={(e) => setLocalDailyBudgets((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseFloat(e.target.value) }))} onBlur={() => saveDailyExecution(row, day.date)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-right text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-400" /></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Gasto</div><input type="number" step="0.01" value={displaySpent ?? ''} onChange={(e) => setLocalSpent((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseFloat(e.target.value) }))} onBlur={() => saveDailyExecution(row, day.date)} className={cn('h-9 w-full rounded-md border px-2 text-right text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-emerald-400', isOverBudget ? 'border-rose-200 bg-white text-rose-600' : isChanged ? 'border-orange-200 bg-white text-orange-600' : 'border-slate-200 bg-white text-slate-700')} /></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Ads</div><input type="number" value={displayOrders ?? ''} onChange={(e) => setLocalOrdersWithAds((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseInt(e.target.value) }))} onBlur={() => saveDailyExecution(row, day.date)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-right text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-400" placeholder="0" /></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{day.total_orders}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">ACOS</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{displayAcos}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">TACOS</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{displayTacos}</div></div></div>
  }

  if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-orange-500" /></div>
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-1 p-1 bg-slate-100/50 rounded-xl mb-4 w-fit border border-slate-200">
      <div
        onClick={() => setActiveTab('DIARIO')}
        className={cn(
          "px-6 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ease-in-out cursor-pointer select-none",
          activeTab === 'DIARIO' 
            ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/50" 
            : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
        )}
      >
        Ads Diário
      </div>
      {campaignTabs.map((group) => {
        const tabKey = String(group.id);
        return (
          <div
            key={tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition-all duration-200 ease-in-out cursor-pointer select-none",
              activeTab === tabKey 
                ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/50" 
                : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
            )}
          >
            <span>{group.name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleDeleteGroup(group.id, group.name);
              }}
              className="text-slate-400 hover:text-red-500 hover:bg-slate-200/50 p-0.5 rounded transition-all ml-1"
              title="Excluir campanha"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>

    <Dialog open={nameCampaignOpen} onOpenChange={setNameCampaignOpen}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Nome da Campanha</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Nome para {newGroupSkus.length} SKU(s) selecionado(s)</label>
            <Input placeholder="Ex: Campanha Dia das Maes" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setNameCampaignOpen(false)}>Cancelar</Button>
          <Button onClick={handleCreateGroupAndAdd} disabled={createGroupMutation.isPending || addGroupItemMutation.isPending || !newGroupName.trim()} className="bg-[#0a72ef] hover:bg-[#0a72ef]/90">
            {(createGroupMutation.isPending || addGroupItemMutation.isPending) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Criar e Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Criar Nova Campanha (Grupo ADS)</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">Nome da Campanha</label>
            <Input placeholder="Ex: Campanha Dia das Maes" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">SKUs da Campanha</label>
            <div className="max-h-[200px] overflow-y-auto rounded-md border border-slate-200">
              {catalog.filter((c) => !c.is_hidden).map((item) => (
                <div key={item.product_sku} className="flex items-center space-x-2 p-2 hover:bg-slate-50">
                  <input type="checkbox" id={`sku-${item.product_sku}`} checked={newGroupSkus.includes(item.product_sku)} onChange={(e) => {
                    if (e.target.checked) setNewGroupSkus([...newGroupSkus, item.product_sku])
                    else setNewGroupSkus(newGroupSkus.filter(s => s !== item.product_sku))
                  }} />
                  <label htmlFor={`sku-${item.product_sku}`} className="text-sm cursor-pointer select-none">
                    <span className="font-medium text-slate-700">{item.erp_name}</span> <span className="text-slate-400 text-xs">({item.product_sku})</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreateGroupOpen(false)}>Cancelar</Button>
          <Button onClick={handleCreateGroup} disabled={createGroupMutation.isPending || addGroupItemMutation.isPending || newGroupSkus.length === 0 || !newGroupName.trim()} className="bg-[#0a72ef] hover:bg-[#0a72ef]/90">
            {(createGroupMutation.isPending || addGroupItemMutation.isPending) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Criar Campanha
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <div className="flex flex-col w-full">
      {/* Cabeçalho de Planejamento Unificado */}
      <div className="flex flex-col gap-4 bg-slate-50/50 p-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200">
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
                  <Button variant="outline" size="sm" onClick={() => setIsDeleting(true)}>Excluir</Button>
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

      {/* Adicionar Planejamento Form */}
      {isAdding && (
        <div className="flex flex-wrap items-end gap-4 border-b border-slate-200 bg-white p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex flex-col space-y-1">
            <label className="px-1 text-[10px] font-bold uppercase text-slate-500 tracking-widest">Tipo de Orçamento</label>
            <div className="relative" ref={budgetTypeRef}>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBudgetTypeOpen(!budgetTypeOpen)}
                className="h-9 w-[180px] justify-between text-left font-normal truncate border-slate-200 text-slate-700 bg-white"
              >
                <span>{newPlan.ads_category === 'CAMPANHA' ? 'Campanha (GMV)' : 'Orçamento Diário'}</span>
                <ChevronDown className="h-4 w-4 opacity-50" />
              </Button>
              {budgetTypeOpen && (
                <div className="absolute top-[calc(100%+4px)] left-0 z-50 w-[180px] bg-white border border-slate-200 rounded-lg shadow-xl animate-in fade-in zoom-in-95 duration-100 p-1 flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewPlan((prev) => ({ ...prev, ads_category: 'DIARIO', ads_group_id: null, product_sku: '' }));
                      setBudgetTypeOpen(false);
                    }}
                    className={cn(
                      "w-full text-left px-2 py-1.5 text-xs font-semibold rounded-md transition-colors flex justify-between items-center",
                      newPlan.ads_category === 'DIARIO' || !newPlan.ads_category
                        ? "bg-slate-50 text-slate-900"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    )}
                  >
                    <span>Orçamento Diário</span>
                    {(newPlan.ads_category === 'DIARIO' || !newPlan.ads_category) && <Check className="h-3.5 w-3.5 text-slate-700" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPlan((prev) => ({ ...prev, ads_category: 'CAMPANHA', ads_group_id: null, product_sku: '' }));
                      setBudgetTypeOpen(false);
                    }}
                    className={cn(
                      "w-full text-left px-2 py-1.5 text-xs font-semibold rounded-md transition-colors flex justify-between items-center",
                      newPlan.ads_category === 'CAMPANHA'
                        ? "bg-slate-50 text-slate-900"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    )}
                  >
                    <span>Campanha (GMV)</span>
                    {newPlan.ads_category === 'CAMPANHA' && <Check className="h-3.5 w-3.5 text-slate-700" />}
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-col space-y-1">
            <label className="px-1 text-[10px] font-bold uppercase text-slate-500 tracking-widest">Produto / Grupo</label>
            <div className="relative" ref={dropdownRef}>
              <Button
                variant="outline"
                role="combobox"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className="h-9 w-[350px] justify-between text-left font-normal truncate border-slate-200 text-slate-700"
              >
                {newPlan.ads_category === 'CAMPANHA' && (newGroupSkus.length > 0 || newGroupIds.length > 0)
                  ? `${newGroupSkus.length + newGroupIds.length} item(s) selecionado(s)`
                  : newPlan.ads_group_id
                  ? combinedGroups.find((group) => group.id === newPlan.ads_group_id)?.name || 'Grupo selecionado'
                  : newPlan.product_sku
                  ? catalog.find(item => item.product_sku === newPlan.product_sku)?.erp_name || newPlan.product_sku
                  : 'Buscar SKU ou Produto...'}
              </Button>
              {open && (
                <div className="absolute top-[calc(100%+4px)] left-0 z-50 w-[350px] bg-white border border-slate-200 rounded-lg shadow-xl animate-in fade-in zoom-in-95 duration-100 p-0 overflow-hidden">
                  <Command>
                    <CommandInput placeholder="Buscar por nome ou SKU..." />
                    <CommandList className="max-h-[300px] overflow-y-auto">
                      <CommandEmpty>Nenhum resultado encontrado.</CommandEmpty>
                      {newPlan.ads_category === 'CAMPANHA' ? (
                        <>
                          <CommandGroup heading="Campanhas Ads Existentes">
                            {combinedGroups.map((group) => (
                              <CommandItem
                                key={`group-${group.id}`}
                                value={`group ${group.code || ''} ${group.name}`}
                                onSelect={() => {
                                  if (newGroupIds.includes(group.id)) {
                                    setNewGroupIds(newGroupIds.filter(id => id !== group.id));
                                  } else {
                                    setNewGroupIds([...newGroupIds, group.id]);
                                  }
                                  setNewPlan((prev) => ({ ...prev, ads_group_id: null, product_sku: '' }));
                                }}
                              >
                                <Check className={cn('mr-2 h-4 w-4', newGroupIds.includes(group.id) ? 'opacity-100' : 'opacity-0')} />
                                <span className="font-medium truncate">{group.name}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandGroup heading="Grupos Comerciais (Auto-preencher SKUs)">
                            {catalogGroups.map((group) => (
                              <CommandItem
                                key={`prodgroup-${group.id}`}
                                value={`prodgroup ${group.code || ''} ${group.name}`}
                                onSelect={() => {
                                  const skus = catalog.filter(c => c.product_group_id === group.id).map(c => c.product_sku);
                                  setNewGroupSkus(Array.from(new Set([...newGroupSkus, ...skus])));
                                  if (!newGroupName) setNewGroupName(group.name);
                                }}
                              >
                                <Plus className="mr-2 h-4 w-4 text-emerald-500" />
                                <span className="font-medium truncate">{group.name}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandGroup heading="Produtos Individuais (Selecionar vários)">
                            {catalog.filter(item => !item.is_hidden).map((item) => (
                              <CommandItem
                                key={`sku-multi-${item.product_sku}`}
                                value={`sku ${item.product_sku} ${item.erp_name}`}
                                onSelect={() => {
                                  if (newGroupSkus.includes(item.product_sku)) {
                                    setNewGroupSkus(newGroupSkus.filter(s => s !== item.product_sku));
                                  } else {
                                    setNewGroupSkus([...newGroupSkus, item.product_sku]);
                                  }
                                  setNewPlan((prev) => ({ ...prev, ads_group_id: null, product_sku: '' }));
                                }}
                              >
                                <Check className={cn('mr-2 h-4 w-4', newGroupSkus.includes(item.product_sku) ? 'opacity-100' : 'opacity-0')} />
                                <div className="flex flex-col overflow-hidden">
                                  <span className="font-medium truncate">{item.erp_name}</span>
                                  <span className="text-[10px] text-slate-500">{item.product_sku}</span>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </>
                      ) : (
                        <>
                          <CommandGroup heading="Campanhas Ads Existentes">
                            {combinedGroups.map((group) => (
                              <CommandItem
                                key={`group-single-${group.id}`}
                                value={`group ${group.code || ''} ${group.name}`}
                                onSelect={() => {
                                  setNewPlan((prev) => ({ ...prev, ads_group_id: group.id, product_sku: '' }));
                                  setNewGroupSkus([]);
                                  setOpen(false);
                                }}
                              >
                                <Check className={cn('mr-2 h-4 w-4', newPlan.ads_group_id === group.id ? 'opacity-100' : 'opacity-0')} />
                                <span className="font-medium truncate">{group.name}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandGroup heading="Grupos Comerciais (Auto-preencher Campanha)">
                            {catalogGroups.map((group) => (
                              <CommandItem
                                key={`prodgroup-single-${group.id}`}
                                value={`prodgroup ${group.code || ''} ${group.name}`}
                                onSelect={() => {
                                  const skus = catalog.filter(c => c.product_group_id === group.id).map(c => c.product_sku);
                                  setNewGroupSkus(Array.from(new Set([...newGroupSkus, ...skus])));
                                  setNewGroupName(group.name);
                                  setNewPlan((prev) => ({ ...prev, ads_category: 'CAMPANHA', ads_group_id: null, product_sku: '' }));
                                }}
                              >
                                <Plus className="mr-2 h-4 w-4 text-emerald-500" />
                                <span className="font-medium truncate">{group.name}</span>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandGroup heading="Produtos Individuais (SKUs)">
                            {catalog.filter(item => !item.is_hidden).map((item) => (
                            <CommandItem
                              key={`sku-${item.product_sku}`}
                              value={`sku ${item.product_sku} ${item.erp_name}`}
                              onSelect={() => {
                                setNewPlan((prev) => ({ ...prev, ads_group_id: null, product_sku: item.product_sku }));
                                setNewGroupSkus([]);
                                setOpen(false);
                              }}
                            >
                              <Check className={cn('mr-2 h-4 w-4', newPlan.product_sku === item.product_sku ? 'opacity-100' : 'opacity-0')} />
                              <div className="flex flex-col overflow-hidden">
                                <span className="font-medium truncate">{item.erp_name}</span>
                                <span className="text-[10px] text-slate-500">{item.product_sku}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                        </>
                      )}
                    </CommandList>
                  </Command>
                </div>
              )}
            </div>
            {newPlan.ads_group_id && selectedGroupItems.length > 0 && (
              <p className="px-1 text-[11px] text-slate-500">SKUs da campanha: {selectedGroupItems.map((item) => item.product_sku).join(', ')}</p>
            )}
          </div>
          <Button onClick={handleAddPlanClick} disabled={upsertDailyMutation.isPending || (newPlan.ads_category === 'CAMPANHA' ? (newGroupIds.length === 0 && newGroupSkus.length === 0) : (!newPlan.product_sku && !newPlan.ads_group_id))} className="bg-[#009b5a] hover:bg-[#00804b] text-white font-semibold h-9 px-6 transition-colors shadow-sm">
            {upsertDailyMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Adicionar Produto à Mesa
          </Button>
          {(adsGroups.length === 0 && catalog.length === 0) && <p className="text-sm text-slate-500">Nenhum produto ou grupo encontrado no sistema.</p>}
        </div>
      )}

      {/* Conteúdo da Tabela ou Estado Vazio */}
      {groupedProducts.length > 0 ? (
        <>
          <div className="grid grid-cols-12 gap-4 p-4 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              <div className="col-span-3">Produto</div>
              <div className="col-span-1 text-right">Orçamento</div>
              <div className="col-span-1 text-right">Gasto</div>
              <div className="col-span-1 text-right">Uso</div>
              <div className="col-span-1 text-right">Ads</div>
              <div className="col-span-1 text-right">Total</div>
              <div className="col-span-2 text-right">ACOS semana</div>
              <div className="col-span-2 text-right">TACOS semana</div>
          </div>

          <div className="divide-y divide-slate-100">
              {groupedProducts.map(group => {
                  const productBudgetUsage = group.weekly_budget > 0 ? (group.weekly_spent / group.weekly_budget) * 100 : 0
                  const isExpanded = expandedProducts.has(group.id)
                  return (
                      <div key={group.id} className="flex flex-col">
                          <div 
                              className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-slate-50 cursor-pointer transition-colors group"
                              onClick={() => toggleProduct(group.id)}
                          >
                              <div className="col-span-3 flex items-center gap-3 truncate">
                                  {isDeleting && (
                                      <input 
                                          type="checkbox"
                                          checked={group.marketplaces.every(m => selectedForDelete.has(getRowId(m)))}
                                          onChange={(e) => {
                                              e.stopPropagation();
                                              const checked = e.target.checked;
                                              setSelectedForDelete(prev => {
                                                  const next = new Set(prev);
                                                  group.marketplaces.forEach(m => {
                                                      const rowId = getRowId(m);
                                                      if (checked) next.add(rowId);
                                                      else next.delete(rowId);
                                                  });
                                                  return next;
                                              });
                                          }}
                                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                                      />
                                  )}
                                  <div className="text-slate-400 shrink-0">
                                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                  </div>
                                  <div className="truncate">
                                      <div className="text-sm font-bold text-slate-900 truncate">{group.product_name}</div>
                                      <div className="text-[10px] text-slate-500 font-medium tracking-wide mt-0.5">
                                          {group.marketplaces.length} MKTPS | {group.member_skus.length > 0 ? group.member_skus.map(sku => catalog.find(c => c.product_sku === sku)?.erp_name || sku).join(' / ') : group.product_sku}
                                      </div>
                                  </div>
                              </div>
                              <div className="col-span-1 text-right text-sm font-bold text-slate-600">
                                  {formatCurrency(group.weekly_budget)}
                              </div>
                              <div className="col-span-1 text-right text-sm font-bold text-slate-900">
                                  {formatCurrency(group.weekly_spent)}
                              </div>
                              <div className="col-span-1 text-right">
                                  <span className={cn(
                                      'inline-flex px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight',
                                      productBudgetUsage >= 100 ? 'bg-rose-50 text-rose-600' : 'bg-[#fafafa] text-[#666666]'
                                  )}>
                                      {formatPct(productBudgetUsage)}
                                  </span>
                              </div>
                              <div className="col-span-1 text-right text-sm font-bold text-slate-600">
                                  {group.total_orders_with_ads}
                              </div>
                              <div className="col-span-1 text-right text-sm font-bold text-slate-600">
                                  {group.total_orders}
                              </div>
                              <div className="col-span-2 flex justify-end items-center gap-2">
                                  <div className="text-right text-sm font-bold text-blue-600">
                                      {formatOptionalPct(group.weekly_acos)}
                                  </div>
                              </div>
                              <div className="col-span-2 flex justify-end items-center gap-2">
                                  <div className="text-right text-sm font-bold text-emerald-600">
                                      {formatOptionalPct(group.weekly_tacos)}
                                  </div>
                                  <div className="ml-2 flex gap-1">
                                      <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-slate-200 transition-opacity" onClick={(e) => { e.stopPropagation(); handleEditPlan(group.marketplaces[0]); }}><Pencil className="h-3 w-3 text-slate-500" /></Button>
                                      <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-red-100 transition-opacity" onClick={(e) => { e.stopPropagation(); void handleProductGroupDelete(group); }}><Trash2 className="h-3 w-3 text-red-500" /></Button>
                                  </div>
                              </div>
                          </div>

                          {isExpanded && (
                              <div className="bg-slate-50/50 border-t border-slate-100 p-4 pl-12 space-y-4">
                                  {/* Horizontal Tabs for Marketplaces */}
                                  <div className="flex flex-wrap items-center gap-2">
                                      {group.marketplaces.map((m: any) => {
                                          const mktId = m.marketplace ?? m.channel;
                                          const isActive = activeMarketplaces[group.id] === mktId || (group.marketplaces[0] === m && !activeMarketplaces[group.id]);
                                          const rowId = getRowId(m);
                                          const isSelected = selectedForDelete.has(rowId);
                                          return (
                                              <button 
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); selectMarketplace(group.id, mktId); }}
                                                  className={cn(
                                                      "flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold transition-all",
                                                      isActive 
                                                          ? "bg-white border-blue-200 text-blue-700 shadow-sm" 
                                                          : "bg-transparent border-slate-200 text-slate-500 hover:bg-white hover:border-slate-300"
                                                  )}
                                              >
                                                  {isDeleting && (
                                                      <input 
                                                          type="checkbox"
                                                          checked={isSelected}
                                                          onChange={(e) => {
                                                              e.stopPropagation();
                                                              toggleDeleteSelection(rowId);
                                                          }}
                                                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                                                      />
                                                  )}
                                                  <Store className="h-4 w-4 shrink-0" />
                                                  {formatMarketplaceLabel(mktId)}
                                              </button>
                                          )
                                      })}
                                      
                                      <div className="relative">
                                          <button 
                                              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-widest hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
                                              onClick={(e) => { e.stopPropagation(); setAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                                          >
                                              <Plus className="h-4 w-4" /> Add Marketplace
                                          </button>
                                          
                                          {addingMktGroupId === group.id && (
                                              <div 
                                                  className="absolute top-full left-0 mt-2 w-[200px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-2 animate-in fade-in zoom-in-95 duration-100"
                                                  onClick={(e) => e.stopPropagation()}
                                              >
                                                  <div className="flex flex-col gap-1">
                                                      <div className="px-2 py-1.5 text-[10px] font-bold uppercase text-slate-400 tracking-widest mb-1 flex justify-between items-center">
                                                          Escolher MKT 
                                                          <button className="hover:text-slate-700" onClick={() => setAddingMktGroupId(null)}>✕</button>
                                                      </div>
                                                      {MARKETPLACE_OPTIONS.filter(mkt => !group.marketplaces.some((m: any) => (m.marketplace ?? m.channel) === mkt.value)).map((mkt) => (
                                                          <button 
                                                              key={mkt.value} 
                                                              onClick={() => { 
                                                                  void handleAddMarketplaceToGroup(group, mkt.value);
                                                                  setAddingMktGroupId(null);
                                                              }}
                                                              className="text-left px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-blue-600 rounded-md transition-colors"
                                                          >
                                                              {mkt.label}
                                                          </button>
                                                      ))}
                                                  </div>
                                              </div>
                                          )}
                                      </div>
                                  </div>

                                  {/* Daily Execution Grid */}
                                  {group.marketplaces.map((m: any) => {
                                      const mktId = m.marketplace ?? m.channel;
                                      const isActive = activeMarketplaces[group.id] === mktId || (group.marketplaces[0] === m && !activeMarketplaces[group.id]);
                                      
                                      if (!isActive) return null;

                                      return (
                                          <div key={mktId} className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
                                              {/* MARKETPLACE METRICS */}
                                              <div className="flex items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                                                  <div className="grid grid-cols-6 gap-6 flex-1">
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Orçamento</div>
                                                          <div className="text-sm font-bold text-slate-700">{formatCurrency(m.weekly_budget)}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Gasto</div>
                                                          <div className="text-sm font-bold text-slate-700">{formatCurrency(m.weekly_spent)}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Ads (Peds)</div>
                                                          <div className="text-sm font-bold text-slate-700">{m.total_orders_with_ads || 0}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Total (Peds)</div>
                                                          <div className="text-sm font-bold text-slate-700">{m.total_orders || 0}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">ACOS</div>
                                                          <div className="text-sm font-bold text-blue-600">{(m.weekly_acos && m.weekly_acos > 0) ? formatPct(m.weekly_acos) : '--'}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">TACOS</div>
                                                          <div className="text-sm font-bold text-emerald-600">{(m.weekly_tacos && m.weekly_tacos > 0) ? formatPct(m.weekly_tacos) : '--'}</div>
                                                      </div>
                                                  </div>
                                                  <Button 
                                                      variant="ghost" 
                                                      size="sm" 
                                                      className="text-red-500 hover:bg-red-50 hover:text-red-600 h-8 flex gap-1 items-center font-bold text-xs" 
                                                      onClick={(e) => { e.stopPropagation(); void handleSingleDelete(m); }}
                                                  >
                                                      <Trash2 className="h-4 w-4" />
                                                      Excluir MKT
                                                  </Button>
                                              </div>

                                              <div className="grid grid-cols-7 gap-2">
                                                  {m.days.map((day: any, i: number) => {
                                                      const key = getDailyKey(m, day.date)
                                                      const displaySpent = localSpent[key] !== undefined ? localSpent[key] : day.spent
                                                      const displayOrders = localOrdersWithAds[key] !== undefined ? localOrdersWithAds[key] : day.orders_with_ads
                                                      const isChanged = localSpent[key] !== undefined || localOrdersWithAds[key] !== undefined
                                                      const displayBudget = localDailyBudgets[key] !== undefined ? localDailyBudgets[key] : day.budget
                                                      const isOverBudget = displaySpent > displayBudget
                                                      const displayAcos = getAcosDisplay(day.acos, displaySpent, displayOrders)
                                                      const displayTacos = getAcosDisplay(day.tacos, displaySpent, day.total_orders)

                                                      return (
                                                          <div key={day.date} className={cn("p-2 border rounded space-y-2 flex flex-col", isOverBudget ? 'border-rose-200 bg-rose-50/30' : 'border-slate-100 bg-slate-50')}>
                                                              <div className="text-center text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 pb-1 flex justify-between px-1">
                                                                  <span>{DAYS_SHORT[i]}</span>
                                                                  <span className="text-slate-400">{formatDateLabel(day.date)}</span>
                                                              </div>
                                                              
                                                              <div className="grid grid-cols-2 gap-1.5 mb-1.5">
                                                                  <div>
                                                                      <label className="text-[8px] font-bold uppercase text-slate-400 block mb-0.5">Orç</label>
                                                                      <input 
                                                                          type="number" step="0.01" 
                                                                          value={displayBudget ?? ''} 
                                                                          onChange={(e) => setLocalDailyBudgets((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseFloat(e.target.value) }))} 
                                                                          onBlur={() => saveDailyExecution(m, day.date)} 
                                                                          className="w-full h-7 rounded border border-slate-200 text-[10px] px-1 text-right font-bold text-slate-700 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 bg-white" 
                                                                      />
                                                                  </div>
                                                                  <div>
                                                                      <label className="text-[8px] font-bold uppercase text-slate-400 block mb-0.5">Gasto</label>
                                                                      <input 
                                                                          type="number" step="0.01" 
                                                                          value={displaySpent ?? ''} 
                                                                          onChange={(e) => setLocalSpent((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseFloat(e.target.value) }))} 
                                                                          onBlur={() => saveDailyExecution(m, day.date)} 
                                                                          className={cn("w-full h-7 rounded border text-[10px] px-1 text-right font-bold outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500", isOverBudget ? 'border-rose-300 bg-rose-50 text-rose-700' : isChanged ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-slate-200 bg-white text-slate-700')} 
                                                                      />
                                                                  </div>
                                                              </div>
                                                              <div>
                                                                  <label className="text-[8px] font-bold uppercase text-slate-400 block mb-0.5">Ads (Peds)</label>
                                                                  <input 
                                                                      type="number" 
                                                                      value={displayOrders ?? ''} 
                                                                      onChange={(e) => setLocalOrdersWithAds((prev) => ({ ...prev, [key]: e.target.value === '' ? NaN : parseInt(e.target.value) }))} 
                                                                      onBlur={() => saveDailyExecution(m, day.date)} 
                                                                      className="w-full h-7 rounded border border-slate-200 text-[10px] px-1 text-right font-bold text-slate-700 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 bg-white" 
                                                                  />
                                                              </div>

                                                              <div className="pt-2 mt-auto border-t border-slate-100 space-y-1">
                                                                  <div className="flex justify-between items-center">
                                                                      <span className="text-[8px] font-bold text-slate-400 uppercase">TOT (Peds)</span>
                                                                      <span className="text-[10px] font-bold text-slate-600">{day.total_orders}</span>
                                                                  </div>
                                                                  <div className="flex justify-between items-center">
                                                                      <span className="text-[8px] font-bold text-slate-400 uppercase">ACOS</span>
                                                                      <span className="text-[10px] font-bold text-blue-600">{displayAcos}</span>
                                                                  </div>
                                                                  <div className="flex justify-between items-center">
                                                                      <span className="text-[8px] font-bold text-slate-400 uppercase">TACOS</span>
                                                                      <span className="text-[10px] font-bold text-emerald-600">{displayTacos}</span>
                                                                  </div>
                                                              </div>
                                                          </div>
                                                      )
                                                  })}
                                              </div>
                                          </div>
                                      )
                                  })}
                              </div>
                          )}
                      </div>
                  )
              })}
          </div>

          {/* Totais do Rodapé */}
          <div className="bg-slate-900 border-t border-slate-800 p-4">
              <div className="grid grid-cols-12 gap-4 items-center">
                  <div className="col-span-3 text-[10px] font-black uppercase tracking-[0.3em] text-white">
                      Totais da Semana
                  </div>
                  <div className="col-span-1 text-right text-xs font-black text-white/70">
                      {formatCurrency(weeklyTotals.budget)}
                  </div>
                  <div className="col-span-1 text-right text-xs font-black text-white">
                      {formatCurrency(weeklyTotals.spent)}
                  </div>
                  <div className="col-span-1 text-right text-xs font-black text-white">
                      {formatPct(weeklyTotals.budget > 0 ? (weeklyTotals.spent / weeklyTotals.budget) * 100 : 0)}
                  </div>
                  <div className="col-span-1 text-right text-xs font-black text-white">
                      {weeklyTotals.ordersWithAds}
                  </div>
                  <div className="col-span-1 text-right text-xs font-black text-white">
                      {weeklyTotals.totalOrders}
                  </div>
                  <div className="col-span-2 text-right text-xs font-black text-blue-400">
                      {formatOptionalPct(weeklyTotals.acos)}
                  </div>
                  <div className="col-span-2 text-right text-xs font-black text-emerald-400">
                      {formatOptionalPct(weeklyTotals.tacos)}
                  </div>
              </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center justify-center bg-slate-50/30 p-12 text-center text-slate-500">
          <Calendar className="mb-3 h-8 w-8 text-slate-300" />
          <p className="font-semibold text-slate-600">Nenhum planejamento semanal</p>
          <p className="mt-1 max-w-sm text-sm">Adicione um novo planejamento para que os produtos apareçam na mesa principal da semana.</p>
        </div>
      )}
    </div>
  </div>
}
