'use client'
import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Loader2, Pencil, Search, Trash2, Store, Plus, X } from 'lucide-react'
import ExcelJS from 'exceljs'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useAdsWeeklyGrid, useDeleteAdsWeekly, useUpsertAdsSpend, useUpsertAdsWeekly, useAdsGroups, useAdsGroupItems, useCreateAdsGroup, useAddAdsGroupItem, useDeleteAdsGroup, type AdSpendDailyGrid, type AdSpendWeeklyCreate, type AdSpendWeeklyGrid, type AdSpendEntry } from '@/hooks/use-ads'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useProductProfileCatalog } from '@/hooks/use-product-profile'
import { DailyInputCell } from '@/components/modules/sales/DailyInputCell'
import { ProductRow } from '@/components/modules/sales/ProductRow'
import { DAYS_SHORT, MARKETPLACE_OPTIONS, type GroupedProductRow, formatCurrency, formatPct, formatOptionalPct, getAcosDisplay, getMonday, formatDate, getRowId, getProductGroupKey, getDailyKey, formatDateLabel, formatMarketplaceLabel } from './ads-utils'
import api from '@/services/api'

import { useQueryClient } from '@tanstack/react-query'

const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export function AdsWeeklyPlanner() {
  const queryClient = useQueryClient()
  const [mounted, setMounted] = useState(false)
  const [currentMonday, setCurrentMonday] = useState(() => getMonday(new Date()))
  const [selectedProduct, setSelectedProduct] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const [budgetTypeOpen, setBudgetTypeOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const budgetTypeRef = useRef<HTMLDivElement>(null)

  const [alertState, setAlertState] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void | Promise<void> }>({ open: false, title: '', message: '', onConfirm: () => {} })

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
  const [newGroupShopeeId, setNewGroupShopeeId] = useState('')
  const [newGroupSkus, setNewGroupSkus] = useState<string[]>([])
  const [newGroupIds, setNewGroupIds] = useState<number[]>([])
  const [activeTab, setActiveTab] = useState<string>('DIARIO')

  const catalogMap = useMemo(() => {
    const map = new Map<string, typeof catalog[0]>()
    catalog.forEach(item => map.set(item.product_sku, item))
    return map
  }, [catalog])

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
      const catalogItem = catalogMap.get(row.product_sku)
      const productName = row.product_name || (catalogItem ? catalogItem.erp_name : row.product_sku)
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
  }, [filteredGrid, activeTab, catalogMap])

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
  const toggleProduct = useCallback((id: string) => {
      setExpandedProducts(prev => {
          const next = new Set(prev)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
      })
  }, [])
  const selectMarketplace = useCallback((groupId: string, mktId: string) => {
      setActiveMarketplaces(prev => ({ ...prev, [groupId]: mktId }))
  }, [])
  const toggleDeleteSelection = useCallback((rowId: string) => setSelectedForDelete((prev) => {
    const next = new Set(prev);
    if (next.has(rowId)) {
      next.delete(rowId);
    } else {
      next.add(rowId);
    }
    return next;
  }), [])

  const handleDeleteGroup = async (groupId: number, name: string) => {
    setAlertState({
      open: true,
      title: 'Excluir Campanha',
      message: `Deseja excluir a campanha "${name}"? Todos os produtos e metas de planejamento desta campanha serão removidos.`,
      onConfirm: async () => {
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
    })
  }

  const handleProductGroupDelete = useCallback(async (group: GroupedProductRow) => {
    setAlertState({
      open: true,
      title: 'Remover Produto',
      message: `Deseja excluir todo o planejamento da semana de todos os marketplaces para "${group.product_name || group.product_sku}"?`,
      onConfirm: async () => {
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
    })
  }, [deleteWeeklyMutation, weekStartStr])

  const saveDailyField = useCallback(async (
        row: AdSpendWeeklyGrid,
        date: string,
        field: keyof AdSpendDailyGrid,
        value: number | null
    ) => {
        const payload: Omit<AdSpendEntry, 'id'> = {
            ads_group_id: row.ads_group_id ?? null,
            product_sku: row.product_sku.trim(),
            channel: row.marketplace ?? row.channel,
            marketplace: row.marketplace ?? row.channel,
            ads_category: row.ads_category || 'DIARIO',
            spend_date: date,
        };
        (payload as Record<string, string | number | null | undefined>)[field] = value
        await upsertDailyMutation.mutateAsync([payload])
        toast.success('Execução diária salva')
    }, [upsertDailyMutation])

  const handleAddPlan = async () => {
    if (!newPlan.ads_group_id && !newPlan.product_sku) return toast.error('Selecione um grupo ADS ou SKU')
    let finalSku = newPlan.product_sku
    if (newPlan.ads_group_id) {
      const primary = selectedGroupItems.find((item) => item.is_primary) ?? selectedGroupItems[0]
      const skuStr: string | undefined = primary?.product_sku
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

  const handleAddMarketplaceToGroup = useCallback(async (group: GroupedProductRow, mkt: string) => {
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
  }, [upsertDailyMutation, weekStartStr, selectMarketplace])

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
      setNewGroupShopeeId('')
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
      setNewGroupShopeeId('')
      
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

  const handleEditPlan = useCallback((row: AdSpendWeeklyGrid) => { setNewPlan({ product_sku: row.product_sku, ads_group_id: row.ads_group_id ?? null, channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, week_start_date: weekStartStr, weekly_budget: row.weekly_budget, orders_with_ads: 0, total_orders: 0 }); setIsAdding(true); setIsEditing(true) }, [weekStartStr])
  const handleSingleDelete = useCallback(async (row: AdSpendWeeklyGrid) => { 
    setAlertState({
      open: true,
      title: 'Remover Planejamento',
      message: `Deseja excluir todo o planejamento da semana para ${(row.product_name || row.group_code || row.product_sku)} - ${formatMarketplaceLabel(row.marketplace ?? row.channel)}?`,
      onConfirm: async () => {
        await deleteWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, week_start_date: weekStartStr }); 
        toast.success('Planejamento removido')
      }
    })
  }, [deleteWeeklyMutation, weekStartStr])
  const handleBatchDelete = async () => { 
    if (selectedForDelete.size === 0) return toast.error('Selecione pelo menos um marketplace para excluir'); 
    setAlertState({
      open: true,
      title: 'Exclusão em Lote',
      message: `Deseja excluir o planejamento de ${selectedForDelete.size} marketplace(s)?`,
      onConfirm: async () => {
        for (const rowId of selectedForDelete) { 
          const row = filteredGrid.find((item) => getRowId(item) === rowId); 
          if (!row) continue; 
          await deleteWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, week_start_date: weekStartStr }) 
        } 
        toast.success(`${selectedForDelete.size} planejamento(s) removido(s)`); 
        setSelectedForDelete(new Set()); 
        setIsDeleting(false) 
      }
    })
  }
  const handleBatchSaveBudgets = async () => { const changed = Object.keys(localWeeklyBudgets); if (changed.length === 0) { setIsEditingMode(false); return } for (const rowId of changed) { const row = filteredGrid.find((item) => getRowId(item) === rowId); if (!row) continue; await upsertWeeklyMutation.mutateAsync({ ads_group_id: row.ads_group_id ?? null, product_sku: row.product_sku.trim(), channel: row.marketplace ?? row.channel, marketplace: row.marketplace ?? row.channel, week_start_date: weekStartStr, weekly_budget: localWeeklyBudgets[rowId], orders_with_ads: 0, total_orders: 0 }) } toast.success('Orcamentos atualizados'); setLocalWeeklyBudgets({}); setIsEditingMode(false) }
  const handleExportExcel = async () => {
    const activeData = filteredGrid.filter(row => {
      const isCampanha = row.ads_category === 'CAMPANHA';
      if (activeTab === 'DIARIO') return !isCampanha;
      return String(row.ads_group_id) === activeTab;
    });
    if (activeData.length === 0) return toast.error('Nao ha dados para exportar');
    const workbook = new ExcelJS.Workbook();

    const darkBg: ExcelJS.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    const whiteBold: Partial<ExcelJS.Font> = { color: { argb: 'FFFFFFFF' }, bold: true, size: 11 };
    const summaryBg: ExcelJS.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    const accentBg: ExcelJS.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    const greenBg: ExcelJS.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF86EFAC' } };
    const yellowBg: ExcelJS.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } };
    const redBg: ExcelJS.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCA5A5' } };

    const DAYS_FULL = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
    const refRow = activeData[0];
    const headers = ['Produto', 'Canal', 'Gasto', 'Vendas ADS', 'Vendas Total', 'ACOS', 'TACOS'];
    const weeklyStartCol = 9;
    const weeklyHeaders = ['Produto', 'Canal', 'Gasto Total', 'Vendas ADS', 'Vendas Totais', 'ACOS Médio', 'TACOS Médio'];

    // === ABA "Dados" (hidden data source) ===
    const wsDados = workbook.addWorksheet('Dados');
    wsDados.state = 'hidden';

    const dayOptions = DAYS_SHORT.map((ds, i) => {
      const dayDate = refRow?.days[i]?.date || '';
      const dateLabel = dayDate ? formatDateLabel(dayDate) : '';
      return `${DAYS_FULL[i]} ${dateLabel}`.trim();
    });

    dayOptions.forEach((dayStr, i) => {
      const startCol = 3 + (i * 7);
      wsDados.getRow(1).getCell(startCol).value = dayStr;
    });

    activeData.forEach((row, pIdx) => {
      const dr = wsDados.getRow(pIdx + 2);
      const title = row.product_name || row.group_code || row.product_sku;
      dr.getCell(1).value = title;
      dr.getCell(2).value = row.marketplace || row.channel || '-';

      DAYS_SHORT.forEach((_ds, dayIdx) => {
        const day = row.days[dayIdx];
        const startCol = 3 + (dayIdx * 7);
        if (day) {
          const isFora = (day.acos != null && day.acos > 7) || (day.tacos != null && day.tacos > 5) || (day.spent > 0 && day.orders_with_ads === 0);
          dr.getCell(startCol).value = day.spent;
          dr.getCell(startCol + 1).value = day.orders_with_ads;
          dr.getCell(startCol + 2).value = day.total_orders || 0;
          
          dr.getCell(startCol + 3).value = day.acos != null ? day.acos / 100 : ((day.spent > 0 && day.orders_with_ads === 0) ? 0 : '--');
          dr.getCell(startCol + 4).value = day.tacos != null ? day.tacos / 100 : ((day.spent > 0 && day.total_orders === 0) ? 0 : '--');
          
          const adsRev = (day.acos && day.acos > 0) ? (day.spent / (day.acos / 100)) : 0;
          const totRev = (day.tacos && day.tacos > 0) ? (day.spent / (day.tacos / 100)) : 0;
          dr.getCell(startCol + 5).value = adsRev;
          dr.getCell(startCol + 6).value = totRev;
        } else {
          dr.getCell(startCol).value = 0;
          dr.getCell(startCol + 1).value = 0;
          dr.getCell(startCol + 2).value = 0;
          dr.getCell(startCol + 3).value = '--';
          dr.getCell(startCol + 4).value = '--';
          dr.getCell(startCol + 5).value = 0;
          dr.getCell(startCol + 6).value = 0;
        }
      });
    });

    // === ABA "Consulta" (user-facing selector) ===
    const wsConsulta = workbook.addWorksheet('📋 Consulta por Dia');

    wsConsulta.getRow(1).getCell(1).value = '🔽 SELECIONE O DIA:';
    wsConsulta.getRow(1).getCell(1).font = { bold: true, size: 12 };
    const selectorCell = wsConsulta.getRow(1).getCell(2);
    selectorCell.value = dayOptions[0];
    selectorCell.font = { bold: true, size: 12, color: { argb: 'FF1D4ED8' } };
    selectorCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };

    selectorCell.dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: [`"${dayOptions.join(',')}"`],
      showErrorMessage: true,
      errorTitle: 'Dia inválido',
      error: 'Selecione um dia da lista.',
    };

    // Right Side: Weekly Summary Title
    wsConsulta.getRow(1).getCell(weeklyStartCol).value = '📊 RESUMO SEMANAL';
    wsConsulta.getRow(1).getCell(weeklyStartCol).font = { bold: true, size: 14 };

    const cr = 3;
    const hRow = wsConsulta.getRow(cr);
    
    // Daily Headers
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = whiteBold;
      c.fill = darkBg;
      c.alignment = { horizontal: 'center' };
    });

    // Weekly Headers
    weeklyHeaders.forEach((h, i) => {
      const c = hRow.getCell(weeklyStartCol + i);
      c.value = h;
      c.font = whiteBold;
      c.fill = darkBg;
      c.alignment = { horizontal: 'center' };
    });

    wsConsulta.getColumn(50).hidden = true;
    wsConsulta.getColumn(51).hidden = true;

    const numRows = activeData.length;
    let wTotalSpent = 0;
    let wTotalSalesAds = 0;
    let wTotalOrders = 0;
    let wTotalAdsRevenue = 0;
    let wTotalRevenue = 0;

    activeData.forEach((row, pIdx) => {
      const rowNum = cr + 1 + pIdx;
      const dr = wsConsulta.getRow(rowNum);
      const title = row.product_name || row.group_code || row.product_sku;
      
      // LEFT SIDE: Dynamic Daily Data
      dr.getCell(1).value = title;
      dr.getCell(2).value = row.marketplace || row.channel || '-';

      const matchFormula = `MATCH($B$1, Dados!$C$1:$BZ$1, 0)`;
      dr.getCell(3).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 0)` };
      dr.getCell(3).numFmt = '"R$" #,##0.00';
      
      dr.getCell(4).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 1)` };
      dr.getCell(5).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 2)` };
      dr.getCell(6).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 3)` };
      dr.getCell(6).numFmt = '0.0%';
      dr.getCell(7).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 4)` };
      dr.getCell(7).numFmt = '0.0%';
      
      dr.getCell(50).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 5)` };
      dr.getCell(51).value = { formula: `OFFSET(Dados!$B${pIdx + 2}, 0, ${matchFormula} + 6)` };
      

      const bg = pIdx % 2 === 0 ? 'FFF8FAFC' : 'FFF1F5F9';
      for (let c = 1; c <= 7; c++) {
        if (!dr.getCell(c).fill || (dr.getCell(c).fill as ExcelJS.FillPattern).fgColor === undefined) {
          dr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        }
        if (c >= 2) dr.getCell(c).alignment = { horizontal: 'center' };
      }

      // RIGHT SIDE: Static Weekly Summary — use backend-provided ACOS/TACOS
      const totalSpent = row.days.reduce((s, d) => s + (d?.spent || 0), 0);
      const totalSales = row.days.reduce((s, d) => s + (d?.orders_with_ads || 0), 0);
      const totalOrders = row.days.reduce((s, d) => s + (d?.total_orders || 0), 0);
      const wAvgAcos = row.weekly_acos;
      const wAvgTacos = row.weekly_tacos;

      // Reverse-engineer revenue from backend ACOS/TACOS for the global total row
      const rowAdsRevenue = (wAvgAcos && wAvgAcos > 0) ? (totalSpent / (wAvgAcos / 100)) : 0;
      const rowTotalRevenue = (wAvgTacos && wAvgTacos > 0) ? (totalSpent / (wAvgTacos / 100)) : 0;

      wTotalSpent += totalSpent;
      wTotalSalesAds += totalSales;
      wTotalOrders += totalOrders;
      wTotalAdsRevenue += rowAdsRevenue;
      wTotalRevenue += rowTotalRevenue;

      dr.getCell(weeklyStartCol).value = title;
      dr.getCell(weeklyStartCol + 1).value = row.marketplace || row.channel || '-';
      dr.getCell(weeklyStartCol + 2).value = totalSpent;
      dr.getCell(weeklyStartCol + 2).numFmt = '"R$" #,##0.00';
      dr.getCell(weeklyStartCol + 3).value = totalSales;
      dr.getCell(weeklyStartCol + 4).value = totalOrders;
      dr.getCell(weeklyStartCol + 5).value = wAvgAcos != null ? `${wAvgAcos.toFixed(1)}%` : '--';
      dr.getCell(weeklyStartCol + 6).value = wAvgTacos != null ? `${wAvgTacos.toFixed(1)}%` : '--';

      if (wAvgAcos != null && wAvgAcos < 5) dr.getCell(weeklyStartCol + 5).fill = greenBg;
      else if (wAvgAcos != null && wAvgAcos < 7) dr.getCell(weeklyStartCol + 5).fill = yellowBg;
      else if (wAvgAcos != null && totalSales > 0) dr.getCell(weeklyStartCol + 5).fill = redBg;

      if (wAvgTacos != null && wAvgTacos < 3) dr.getCell(weeklyStartCol + 6).fill = greenBg;
      else if (wAvgTacos != null && wAvgTacos < 5) dr.getCell(weeklyStartCol + 6).fill = yellowBg;
      else if (wAvgTacos != null) dr.getCell(weeklyStartCol + 6).fill = redBg;

      for (let c = weeklyStartCol; c <= weeklyStartCol + 6; c++) {
        if (!dr.getCell(c).fill || (dr.getCell(c).fill as ExcelJS.FillPattern).fgColor === undefined) {
          dr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        }
        if (c >= weeklyStartCol + 1) dr.getCell(c).alignment = { horizontal: 'center' };
      }
    });

    // Apply conditional formatting to Daily ACOS and TACOS
    wsConsulta.addConditionalFormatting({
      ref: `F4:F${cr + 1 + numRows - 1}`,
      rules: [
        { type: 'expression', formulae: ['AND(ISNUMBER(F4), F4>=0, F4<0.05)'], style: { fill: greenBg, font: { color: { argb: 'FF000000' } } }, priority: 1 },
        { type: 'expression', formulae: ['AND(ISNUMBER(F4), F4>=0.05, F4<0.07)'], style: { fill: yellowBg, font: { color: { argb: 'FF000000' } } }, priority: 2 },
        { type: 'expression', formulae: ['AND(ISNUMBER(F4), F4>=0.07)'], style: { fill: redBg, font: { color: { argb: 'FF000000' } } }, priority: 3 }
      ]
    });
    wsConsulta.addConditionalFormatting({
      ref: `G4:G${cr + 1 + numRows - 1}`,
      rules: [
        { type: 'expression', formulae: ['AND(ISNUMBER(G4), G4>=0, G4<0.03)'], style: { fill: greenBg, font: { color: { argb: 'FF000000' } } }, priority: 1 },
        { type: 'expression', formulae: ['AND(ISNUMBER(G4), G4>=0.03, G4<0.05)'], style: { fill: yellowBg, font: { color: { argb: 'FF000000' } } }, priority: 2 },
        { type: 'expression', formulae: ['AND(ISNUMBER(G4), G4>=0.05)'], style: { fill: redBg, font: { color: { argb: 'FF000000' } } }, priority: 3 }
      ]
    });



    // Total row
    const sumRowNum = cr + 1 + numRows;
    const sumRow = wsConsulta.getRow(sumRowNum);
    sumRow.getCell(1).value = 'TOTAL DO DIA';
    sumRow.getCell(1).font = { bold: true };
    sumRow.getCell(3).value = { formula: `SUM(C4:C${sumRowNum - 1})` };
    sumRow.getCell(3).numFmt = '"R$" #,##0.00';
    sumRow.getCell(4).value = { formula: `SUM(D4:D${sumRowNum - 1})` };
    sumRow.getCell(5).value = { formula: `SUM(E4:E${sumRowNum - 1})` };
    sumRow.getCell(6).value = { formula: `IF(SUM(AX4:AX${sumRowNum - 1})>0, SUM(C4:C${sumRowNum - 1})/SUM(AX4:AX${sumRowNum - 1}), "--")` };
    sumRow.getCell(6).numFmt = '0.0%';
    sumRow.getCell(7).value = { formula: `IF(SUM(AY4:AY${sumRowNum - 1})>0, SUM(C4:C${sumRowNum - 1})/SUM(AY4:AY${sumRowNum - 1}), "--")` };
    sumRow.getCell(7).numFmt = '0.0%';

    for (let c = 1; c <= 7; c++) {
      sumRow.getCell(c).fill = summaryBg;
      sumRow.getCell(c).font = { ...sumRow.getCell(c).font, bold: true };
      if (c >= 2) sumRow.getCell(c).alignment = { horizontal: 'center' };
    }

    // Weekly Total Row
    sumRow.getCell(weeklyStartCol).value = 'TOTAL DA SEMANA';
    sumRow.getCell(weeklyStartCol).font = { bold: true };
    sumRow.getCell(weeklyStartCol + 2).value = wTotalSpent;
    sumRow.getCell(weeklyStartCol + 2).numFmt = '"R$" #,##0.00';
    sumRow.getCell(weeklyStartCol + 3).value = wTotalSalesAds;
    sumRow.getCell(weeklyStartCol + 4).value = wTotalOrders;
    const gAvgAcos = wTotalAdsRevenue > 0 ? (wTotalSpent / wTotalAdsRevenue * 100) : 0;
    const gAvgTacos = wTotalRevenue > 0 ? (wTotalSpent / wTotalRevenue * 100) : 0;
    sumRow.getCell(weeklyStartCol + 5).value = wTotalAdsRevenue > 0 ? `${gAvgAcos.toFixed(1)}%` : '--';
    sumRow.getCell(weeklyStartCol + 6).value = wTotalRevenue > 0 ? `${gAvgTacos.toFixed(1)}%` : '--';
    for (let c = weeklyStartCol; c <= weeklyStartCol + 6; c++) {
      sumRow.getCell(c).fill = summaryBg;
      sumRow.getCell(c).font = { ...sumRow.getCell(c).font, bold: true };
      if (c >= weeklyStartCol + 1) sumRow.getCell(c).alignment = { horizontal: 'center' };
    }

    // === DETALHAMENTO SEMANAL (Bottom tables) ===
    let wCr = sumRowNum + 3;
    wsConsulta.getRow(wCr).getCell(1).value = '📊 DETALHAMENTO DA SEMANA';
    wsConsulta.getRow(wCr).getCell(1).font = { bold: true, size: 14 };
    wCr += 2;

    const maxProductsPerTable = 3;
    const chunks: typeof activeData[] = [];
    for (let i = 0; i < activeData.length; i += maxProductsPerTable) {
      chunks.push(activeData.slice(i, i + maxProductsPerTable));
    }

    chunks.forEach((chunk, chunkIdx) => {
      if (chunkIdx > 0) wCr += 2;

      const superRow = wsConsulta.getRow(wCr);
      superRow.getCell(1).value = 'Dia';
      superRow.getCell(1).fill = darkBg;
      superRow.getCell(1).font = whiteBold;

      let wCol = 2;
      chunk.forEach((row, pIdx) => {
        const startCol = wCol;
        const endCol = wCol + 4;
        wsConsulta.mergeCells(wCr, startCol, wCr, endCol);
        const title = row.product_name || row.group_code || row.product_sku;
        const cell = superRow.getCell(startCol);
        cell.value = title;
        cell.alignment = { horizontal: 'center' };
        cell.font = whiteBold;
        cell.fill = pIdx % 2 === 0 ? darkBg : accentBg;
        wCol = endCol + 1;
      });
      wCr++;

      const subRow = wsConsulta.getRow(wCr);
      subRow.getCell(1).value = '';
      let sc = 2;
      chunk.forEach(() => {
        subRow.getCell(sc).value = 'Gasto';
        subRow.getCell(sc).font = { bold: true, size: 9 };
        subRow.getCell(sc + 1).value = 'Vendas por Ads';
        subRow.getCell(sc + 1).font = { bold: true, size: 9 };
        subRow.getCell(sc + 2).value = 'Vendas Totais';
        subRow.getCell(sc + 2).font = { bold: true, size: 9 };
        subRow.getCell(sc + 3).value = 'ACOS';
        subRow.getCell(sc + 3).font = { bold: true, size: 9 };
        subRow.getCell(sc + 4).value = 'TACOS';
        subRow.getCell(sc + 4).font = { bold: true, size: 9 };
        for (let i = 0; i < 5; i++) subRow.getCell(sc + i).alignment = { horizontal: 'center' };
        sc += 5;
      });
      wCr++;

      DAYS_SHORT.forEach((wDayLabel, wDayIdx) => {
        const dataRow = wsConsulta.getRow(wCr);
        const wDayDate = refRow?.days[wDayIdx]?.date || '';
        dataRow.getCell(1).value = `${wDayLabel} ${wDayDate ? formatDateLabel(wDayDate) : ''}`;

        let dc = 2;
        chunk.forEach(row => {
          const wDay = row.days[wDayIdx];
          if (wDay) {
            dataRow.getCell(dc).value = wDay.spent;
            dataRow.getCell(dc).numFmt = '"R$" #,##0.00';
            dataRow.getCell(dc + 1).value = wDay.orders_with_ads;
            dataRow.getCell(dc + 2).value = wDay.total_orders;
            dataRow.getCell(dc + 3).value = getAcosDisplay(wDay.acos, wDay.spent, wDay.orders_with_ads);
            if (wDay.acos != null) {
              if (wDay.acos < 5) dataRow.getCell(dc + 3).fill = greenBg;
              else if (wDay.acos < 7) dataRow.getCell(dc + 3).fill = yellowBg;
              else dataRow.getCell(dc + 3).fill = redBg;
            }
            if (wDay.spent > 0 && wDay.orders_with_ads === 0) dataRow.getCell(dc + 3).fill = redBg;
            
            dataRow.getCell(dc + 4).value = getAcosDisplay(wDay.tacos, wDay.spent, wDay.total_orders);
            if (wDay.tacos != null) {
              if (wDay.tacos < 3) dataRow.getCell(dc + 4).fill = greenBg;
              else if (wDay.tacos < 5) dataRow.getCell(dc + 4).fill = yellowBg;
              else dataRow.getCell(dc + 4).fill = redBg;
            }
            if (wDay.spent > 0 && (wDay.total_orders || 0) === 0) dataRow.getCell(dc + 4).fill = redBg;
            
            for (let i = 0; i < 5; i++) dataRow.getCell(dc + i).alignment = { horizontal: 'center' };
          }
          dc += 5;
        });
        wCr++;
      });
    });

    wsConsulta.columns.forEach(c => { c.width = 16; });
    wsConsulta.getColumn(1).width = 28;
    wsConsulta.getColumn(weeklyStartCol).width = 28;

    const buffer = await workbook.xlsx.writeBuffer();
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(new Blob([buffer]));
    const dStart = new Date(`${weekStartStr}T00:00:00`);
    const dEnd = new Date(dStart);
    dEnd.setDate(dStart.getDate() + 6);
    const startFmt = dStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }).replace('/', '-');
    const endFmt = dEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }).replace('/', '-');
    const dataStr = `${startFmt} a ${endFmt}`;
    const typeStr = activeTab === 'DIARIO' ? 'Individual' : 'Campanha';
    link.download = `Ads ${dataStr} ${typeStr}.xlsx`;
    link.click();
  };

  const renderExpandedDay = (row: AdSpendWeeklyGrid, day: AdSpendDailyGrid, idx: number) => {
    const isOverBudget = day.spent > (day.budget ?? 0)
    const displayAcos = getAcosDisplay(day.acos, day.spent, day.orders_with_ads)
    const displayTacos = getAcosDisplay(day.tacos, day.spent, day.total_orders)
    return <div key={day.date} className={cn('grid grid-cols-[110px_140px_140px_140px_140px_120px_120px] items-center gap-4 border-b px-4 py-3 last:border-b-0', isOverBudget ? 'border-rose-100 bg-rose-50/30' : 'border-slate-100')}><div><div className="text-xs font-bold uppercase tracking-wide text-slate-700">{DAYS_SHORT[idx]}</div><div className="text-xs text-slate-500">{mounted ? new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '--/--'}</div></div>
        <DailyInputCell
            serverValue={day.budget}
            type="budget"
            label="Orçamento"
            onCommit={(v) => saveDailyField(row, day.date, 'budget', v)}
        />
        <DailyInputCell
            serverValue={day.spent}
            type="spent"
            label="Gasto"
            isOverBudget={day.spent > (day.budget ?? 0)}
            onCommit={(v) => saveDailyField(row, day.date, 'spent', v)}
        />
        <DailyInputCell
            serverValue={day.orders_with_ads}
            type="orders"
            label="Ads"
            step="1"
            onCommit={(v) => saveDailyField(row, day.date, 'orders_with_ads', v)}
        />
        <div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{day.total_orders}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">ACOS</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{displayAcos}</div></div><div><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">TACOS</div><div className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-600">{displayTacos}</div></div></div>
  }

  if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#0070f3]" /></div>
  return <div className="w-full space-y-4 text-slate-900">
    <div className="flex flex-wrap gap-1 p-1 bg-slate-50 rounded-lg mb-4 w-fit border border-slate-200">
      <div
        onClick={() => setActiveTab('DIARIO')}
        className={cn(
          "px-6 py-2.5 text-xs font-bold rounded-md transition-all duration-200 ease-in-out cursor-pointer select-none",
          activeTab === 'DIARIO' 
            ? "bg-white text-slate-950 shadow-sm border border-slate-200" 
            : "text-slate-500 hover:text-slate-950 hover:bg-slate-100/50"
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
              "flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-md transition-all duration-200 ease-in-out cursor-pointer select-none",
              activeTab === tabKey 
                ? "bg-white text-slate-950 shadow-sm border border-slate-200" 
                : "text-slate-500 hover:text-slate-950 hover:bg-slate-100/50"
            )}
          >
            <span>{group.name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleDeleteGroup(group.id, group.name);
              }}
              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-0.5 rounded transition-all ml-1"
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
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500">ID Produto Shopee (Opcional)</label>
            <Input placeholder="Ex: 22598098387" value={newGroupShopeeId} onChange={(e) => setNewGroupShopeeId(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setNameCampaignOpen(false)}>Cancelar</Button>
          <Button onClick={handleCreateGroupAndAdd} disabled={createGroupMutation.isPending || addGroupItemMutation.isPending || !newGroupName.trim()} className="bg-[#0070f3] hover:bg-[#0070f3]/90 text-white">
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
            <label className="text-xs font-bold uppercase text-slate-500">ID Produto Shopee (Opcional)</label>
            <Input placeholder="Ex: 22598098387" value={newGroupShopeeId} onChange={(e) => setNewGroupShopeeId(e.target.value)} />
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
          <Button onClick={handleCreateGroup} disabled={createGroupMutation.isPending || addGroupItemMutation.isPending || newGroupSkus.length === 0 || !newGroupName.trim()} className="bg-[#0070f3] hover:bg-[#0070f3]/90 text-white">
            {(createGroupMutation.isPending || addGroupItemMutation.isPending) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Criar Campanha
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <div className="flex flex-col w-full space-y-0">
      {/* Cabeçalho de Planejamento Unificado */}
      <div className="flex flex-col gap-4 bg-slate-50 border border-slate-200 rounded-t-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-1.5">
              <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-slate-200 transition-colors" onClick={() => setCurrentMonday((prev) => { const next = new Date(prev); next.setDate(next.getDate() - 7); return next })}><ChevronLeft className="h-4 w-4 text-slate-500" /></button>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-[11px] font-bold tracking-tight text-slate-900 min-w-[140px] text-center tabular-nums">
                    {mounted ? `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}` : '...'}
                  </span>
              </div>
              <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-slate-200 transition-colors" onClick={() => setCurrentMonday((prev) => { const next = new Date(prev); next.setDate(next.getDate() + 7); return next })}><ChevronRight className="h-4 w-4 text-slate-500" /></button>
          </div>
          <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 group-focus-within:text-[#0070f3] transition-colors" />
              <input 
                  type="text" 
                  placeholder="Search product, marketplace or SKU..." 
                  value={selectedProduct} 
                  onChange={(e) => setSelectedProduct(e.target.value)} 
                  className="h-9 w-full sm:w-[320px] pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:ring-1 focus:ring-[#0070f3] transition-all text-slate-900 placeholder:text-slate-400" 
              />
              {selectedProduct && (
                <button 
                  onClick={() => setSelectedProduct('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 hover:text-slate-950"
                >
                  CLEAR
                </button>
              )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isDeleting && !isEditingMode && (
              <>
                  <input type="file" accept=".csv" className="hidden" id="shopee-csv-upload" multiple onChange={async (e) => {
                      const files = e.target.files
                      if (!files || files.length === 0) return
                      const toastId = toast.loading(`Processando ${files.length} arquivo(s)...`)
                      
                      let totalProcessed = 0;
                      let totalUnmapped = 0;
                      let errors = 0;

                      for (let i = 0; i < files.length; i++) {
                          const formData = new FormData()
                          formData.append('file', files[i])
                          try {
                              const { data } = await api.post('/ads/upload/shopee', formData)
                              totalProcessed += data.inserted_count || 0;
                              totalUnmapped += data.unmapped_products?.length || 0;
                           } catch (err) {
                               errors++;
                               const axiosError = err as { response?: { data?: { detail?: string } } }
                               console.error(axiosError.response?.data?.detail || 'Erro ao processar CSV')
                           }
                      }
                      
                      if (errors === 0) {
                          toast.success(`${totalProcessed} registros processados com sucesso!`, { id: toastId })
                      } else {
                          toast.error(`${totalProcessed} registros processados. Falha em ${errors} arquivo(s).`, { id: toastId, duration: 5000 })
                      }

                      if (totalUnmapped > 0) {
                          toast.warning(`${totalUnmapped} produtos não mapeados no total.`, { duration: 5000 })
                      }
                      
                      queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
                      queryClient.invalidateQueries({ queryKey: ['ads-daily-snapshots'] })
                      
                      e.target.value = ''
                  }} />
                  <button className="border border-slate-200 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-600 hover:text-slate-900 text-xs font-medium" onClick={() => document.getElementById('shopee-csv-upload')?.click()}>Importar CSV Shopee</button>
                                    <button className="border border-slate-200 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-600 hover:text-slate-900 text-xs font-medium" onClick={handleExportExcel}>Exportar Excel</button>

                  {filteredGrid.length > 0 && (
                      <button className="border border-slate-200 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-600 hover:text-slate-900 text-xs font-medium" onClick={() => setIsDeleting(true)}>Excluir</button>
                  )}
              </>
          )}
          {isDeleting && (
              <>
                  <button onClick={handleBatchDelete} disabled={selectedForDelete.size === 0 || deleteWeeklyMutation.isPending} className="px-4 py-2 rounded-lg bg-[#f43f5e] hover:bg-[#f43f5e]/90 text-white text-xs font-bold transition-colors">
                      {deleteWeeklyMutation.isPending ? '...' : `Excluir (${selectedForDelete.size})`}
                  </button>
                  <button className="border border-slate-200 px-4 py-2 rounded-lg bg-transparent hover:bg-slate-50 transition-colors text-slate-600 hover:text-slate-900 text-xs font-medium" onClick={() => { setSelectedForDelete(new Set()); setIsDeleting(false) }}>Cancelar</button>
              </>
          )}
          <button onClick={() => { if (isAdding) resetPlanForm(); else setIsAdding(true) }} className={cn("px-4 py-2 rounded-lg text-xs font-bold transition-colors", isAdding ? 'border border-slate-200 bg-transparent text-slate-500 hover:text-slate-950' : 'bg-[#0070f3] hover:bg-[#0070f3]/90 text-white')}>
              {isAdding ? 'Cancelar' : 'Novo planejamento'}
          </button>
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
          <div className="grid grid-cols-12 gap-4 p-4 bg-slate-100 border-x border-slate-200 text-[10px] font-bold uppercase tracking-widest text-slate-500">
              <div className="col-span-3">Produto</div>
              <div className="col-span-1 text-right">Orçamento</div>
              <div className="col-span-1 text-right">Gasto</div>
              <div className="col-span-1 text-right">Uso</div>
              <div className="col-span-1 text-right">Ads</div>
              <div className="col-span-1 text-right">Total</div>
              <div className="col-span-2 text-right">ACOS semana</div>
              <div className="col-span-2 text-right pr-14">TACOS semana</div>
          </div>

          <div className="divide-y divide-slate-100 border-x border-slate-200">
              {groupedProducts.map(group => (
    <ProductRow
        key={group.id}
        group={group}
        isExpanded={expandedProducts.has(group.id)}
        isDeleting={isDeleting}
        selectedForDelete={selectedForDelete}
        activeMarketplace={activeMarketplaces[group.id]}
        addingMktGroupId={addingMktGroupId}
        catalogMap={catalogMap}
        mounted={mounted}
        weekStartStr={weekStartStr}
        onToggleExpand={toggleProduct}
        onSelectMarketplace={selectMarketplace}
        onToggleDeleteSelection={toggleDeleteSelection}
        onEditPlan={handleEditPlan}
        onDeleteProduct={handleProductGroupDelete}
        onDeleteSingle={handleSingleDelete}
        onAddMarketplace={handleAddMarketplaceToGroup}
        onSetAddingMktGroupId={setAddingMktGroupId}
        onSaveDailyField={saveDailyField}
    />
))}
          </div>

          {/* Totais do Rodapé */}
          <div className="bg-slate-50 border border-slate-200 rounded-b-2xl p-4">
              <div className="grid grid-cols-12 gap-4 items-center">
                  <div className="col-span-3 text-[10px] font-black uppercase tracking-[0.3em] text-slate-900">
                      Totais da Semana
                  </div>
                  <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-slate-500">
                      {formatCurrency(weeklyTotals.budget)}
                  </div>
                  <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-slate-900">
                      {formatCurrency(weeklyTotals.spent)}
                  </div>
                  <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-slate-900">
                      {formatPct(weeklyTotals.budget > 0 ? (weeklyTotals.spent / weeklyTotals.budget) * 100 : 0)}
                  </div>
                  <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-slate-900">
                      {weeklyTotals.ordersWithAds}
                  </div>
                  <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-slate-900">
                      {weeklyTotals.totalOrders}
                  </div>
                  <div className="col-span-2 text-right text-xs font-mono tabular-nums font-black text-[#0070f3]">
                      {formatOptionalPct(weeklyTotals.acos)}
                  </div>
                  <div className="col-span-2 text-right text-xs font-mono tabular-nums font-black text-[#4ade80] pr-14">
                      {formatOptionalPct(weeklyTotals.tacos)}
                  </div>
              </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center justify-center bg-white border border-slate-200 border-t-0 rounded-b-2xl p-12 text-center text-slate-500">
          <Calendar className="mb-3 h-8 w-8 text-slate-300" />
          <p className="font-semibold text-slate-900">Nenhum planejamento semanal</p>
          <p className="mt-1 max-w-sm text-sm">Adicione um novo planejamento para que os produtos apareçam na mesa principal da semana.</p>
        </div>
      )}

      <AlertDialog open={alertState.open} onOpenChange={(open) => setAlertState(prev => ({ ...prev, open }))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{alertState.title}</AlertDialogTitle>
            <AlertDialogDescription>{alertState.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              alertState.onConfirm()
              setAlertState(prev => ({ ...prev, open: false }))
            }}>
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  </div>
}
