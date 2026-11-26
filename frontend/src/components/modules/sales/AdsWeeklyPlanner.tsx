'use client'
import { Checkbox } from "@/components/ui/checkbox"
import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import type * as ExcelJSType from 'exceljs'
import { toast } from 'sonner'
import { Button } from "@/components/ui/button"
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useAdsRangeGrid, useDeleteAdsWeekly, useUpsertAdsSpend, useUpsertAdsWeekly, useAdsGroups, useAdsGroupItems, useCreateAdsGroup, useAddAdsGroupItem, useDeleteAdsGroup, type AdSpendDailyGrid, type AdSpendWeeklyCreate, type AdSpendWeeklyGrid, type AdSpendEntry } from '@/hooks/use-ads'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useProductProfileCatalog } from '@/hooks/use-product-profile'
import { DailyInputCell } from '@/components/modules/sales/DailyInputCell'
import {
  type GroupedProductRow,
  buildExcelColumnName,
  consolidateAdsRangeRows,
  enumerateDatesInRange,
  getAcosDisplay,
  getMonday,
  formatDate,
  getRowId,
  groupAdsProducts,
  formatDateLabel,
  formatMarketplaceLabel,
  getWeekdayFull,
  getWeekdayShort,
  isSingleMonSunWeek,
} from './ads-utils'
import api from '@/services/api'
import AdsTableAstryx from './AdsTableAstryx';
import { ShopeeAdsImportDialog } from '@/components/modules/marketing/ShopeeAdsImportDialog';
import { TikTokAdsImportDialog } from '@/components/modules/marketing/TikTokAdsImportDialog';
import { MercadoLivreAdsImportDialog } from '@/components/modules/marketing/MercadoLivreAdsImportDialog';
import { ProductRowExpanded } from './ProductRow';
import type { AdsItem } from './AdsTableAstryx';

import { useQueryClient } from '@tanstack/react-query'

export interface AdsWeeklyPlannerProps {
  dateRange?: { start: string; end: string }
  rangeGrid?: AdSpendWeeklyGrid[]
  isRangeLoading?: boolean
}

export function AdsWeeklyPlanner({
  dateRange,
  rangeGrid,
  isRangeLoading,
}: AdsWeeklyPlannerProps = {}) {
  const queryClient = useQueryClient()
  const [shopeeImportOpen, setShopeeImportOpen] = useState(false)
  const [tiktokImportOpen, setTiktokImportOpen] = useState(false)
  const [mlImportOpen, setMlImportOpen] = useState(false)
  const mounted = true // This planner is loaded with ssr: false.
  const defaultRange = useMemo(() => {
    const monday = getMonday(new Date())
    const sunday = new Date(monday)
    sunday.setDate(sunday.getDate() + 6)
    return { start: formatDate(monday), end: formatDate(sunday) }
  }, [])
  const activeRange = dateRange ?? defaultRange
  const isSingleWeekRange = useMemo(
    () => isSingleMonSunWeek(activeRange.start, activeRange.end),
    [activeRange.start, activeRange.end],
  )
  const currentMonday = useMemo(
    () => getMonday(new Date(`${activeRange.end}T12:00:00`)),
    [activeRange.end],
  )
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

  const weekStartStr = formatDate(currentMonday)
  const fallbackGridQuery = useAdsRangeGrid(activeRange.start, activeRange.end, {
    enabled: rangeGrid === undefined,
  })
  const rawGrid = useMemo(
    () => rangeGrid ?? fallbackGridQuery.data ?? [],
    [rangeGrid, fallbackGridQuery.data],
  )
  const isLoading = isRangeLoading ?? (rangeGrid === undefined ? fallbackGridQuery.isLoading : false)
  const grid = useMemo(
    () => consolidateAdsRangeRows(rawGrid, activeRange.start, activeRange.end),
    [rawGrid, activeRange.start, activeRange.end],
  )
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

  const groupedProducts = useMemo(() => groupAdsProducts(filteredGrid, row =>
    row.product_name || catalogMap.get(row.product_sku)?.erp_name || row.product_sku,
  ), [filteredGrid, catalogMap])

  const astryxData = useMemo<AdsItem[]>(() => {
    return groupedProducts.flatMap(gp => {
      let categoryLabel = 'Ads Diário';
      const isCampanha = gp.marketplaces.some(m => m.ads_category === 'CAMPANHA');
      if (isCampanha) {
        const groupId = gp.marketplaces.find(m => m.ads_category === 'CAMPANHA')?.ads_group_id;
        if (groupId) {
          categoryLabel = adsGroups.find(g => g.id === groupId)?.name || `Campanha ${groupId}`;
        }
      }

      const findCatalogImage = (sku: string) => {
        if (!sku) return null;
        const exact = catalogMap.get(sku);
        if (exact?.image_url) return exact.image_url;
        const trimmed = catalogMap.get(sku.trim());
        if (trimmed?.image_url) return trimmed.image_url;
        for (const [catSku, item] of catalogMap.entries()) {
          if (catSku.toLowerCase().trim() === sku.toLowerCase().trim() && item.image_url) {
            return item.image_url;
          }
        }
        return null;
      };

      let rawImageUrl = findCatalogImage(gp.product_sku);
      if (!rawImageUrl && gp.member_skus?.length > 0) {
        for (const mSku of gp.member_skus) {
          const mImg = findCatalogImage(mSku);
          if (mImg) {
            rawImageUrl = mImg;
            break;
          }
        }
      }

      let imageUrl: string | null = null;
      if (rawImageUrl) {
        const firstImg = rawImageUrl.split(',')[0].trim();
        imageUrl = firstImg.length > 0 ? firstImg : null;
      }

      const rowId = gp.id;
      const isExpanded = expandedProducts.has(rowId);
      const rows: AdsItem[] = [];

      rows.push({
          id: rowId,
          category: categoryLabel,
          product: gp.product_name,
          sku: gp.product_sku,
          image_url: imageUrl,
          decision: 'Manter',
          budget: gp.weekly_budget || 0,
          spent: gp.weekly_spent || 0,
          ads_revenue: gp._adsRevenue || 0,
          usage: gp.weekly_budget > 0 ? ((gp.weekly_spent || 0) / gp.weekly_budget) * 100 : 0,
          ads: gp.total_orders_with_ads || 0,
          total: gp.total_orders || 0,
          acos_week: gp.weekly_acos ?? null,
          tacos_week: gp.weekly_tacos ?? null,
          isExpanded,
          originalRow: gp,
      });

      if (isExpanded) {
         rows.push({
            id: `${rowId}-days-container`,
            category: categoryLabel,
            product: '',
            sku: '', 
            image_url: imageUrl,
            decision: '',
            budget: 0,
            spent: 0,
            ads_revenue: 0,
            usage: 0,
            ads: 0,
            total: 0,
            acos_week: null,
            tacos_week: null,
            isDailyRowContainer: true,
            originalRow: gp
         });
      }
      return rows;
    });
  }, [groupedProducts, expandedProducts, catalogMap, adsGroups]);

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

  const resetPlanForm = () => { setNewPlan({ product_sku: '', ads_group_id: null, channel: 'GLOBAL', marketplace: 'SHOPEE', week_start_date: weekStartStr, ads_category: 'DIARIO', orders_with_ads: 0, total_orders: 0 }); setNewGroupSkus([]); setNewGroupIds([]); setIsAdding(false); setIsEditing(false) }
  const toggleProduct = useCallback((id: string) => {
      setExpandedProducts(prev => {
          if (prev.has(id)) {
            return new Set();
          }
          return new Set([id]);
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
    
    await upsertDailyMutation.mutateAsync([{ ads_group_id: newPlan.ads_group_id ?? null, product_sku: finalSku.trim(), channel: newPlan.marketplace ?? newPlan.channel, marketplace: newPlan.marketplace ?? newPlan.channel, ads_category: newPlan.ads_category || 'DIARIO', spend_date: isSingleWeekRange ? weekStartStr : activeRange.start, budget: null, spent: null, orders_with_ads: null, total_orders: null }])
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
    const preferredGroupId =
      group.marketplaces.find((m) => m.ads_category !== 'CAMPANHA' && m.ads_group_id)?.ads_group_id ??
      null

    if (group.marketplaces.some(m => (m.marketplace ?? m.channel) === mkt)) {
      return toast.error('Marketplace ja existe nesse produto')
    }

    await upsertDailyMutation.mutateAsync([{ 
      ads_group_id: preferredGroupId, 
      product_sku: group.product_sku.trim(), 
      channel: mkt, 
      marketplace: mkt, 
      ads_category: 'DIARIO', 
      spend_date: isSingleWeekRange ? weekStartStr : activeRange.start, 
      budget: null, 
      spent: null, 
      orders_with_ads: null, 
      total_orders: null 
    }])
    toast.success(`Marketplace adicionado`)
    selectMarketplace(group.id, mkt)
  }, [upsertDailyMutation, weekStartStr, isSingleWeekRange, activeRange.start, selectMarketplace])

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
  const handleExportExcel = async (returnBase64: boolean = false) => {
    const activeData = filteredGrid;
    if (activeData.length === 0) return toast.error('Nao ha dados para exportar');
    const periodDates = enumerateDatesInRange(activeRange.start, activeRange.end);
    if (periodDates.length === 0) return toast.error('Periodo de exportacao invalido');

    const now = new Date();
    const monthStart = formatDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const todayStr = formatDate(now);
    const monthEnd =
      activeRange.end > todayStr && activeRange.end.slice(0, 7) === monthStart.slice(0, 7)
        ? activeRange.end
        : todayStr;

    let monthGrid: AdSpendWeeklyGrid[] = [];
    try {
      const rawMonthGrid =
        activeRange.start === monthStart && activeRange.end === monthEnd
          ? rawGrid
          : await queryClient.fetchQuery<AdSpendWeeklyGrid[]>({
              queryKey: ['ads-weekly-grid', 'range', monthStart, monthEnd],
              staleTime: 5 * 60 * 1000,
              queryFn: async () => {
                const params = new URLSearchParams({
                  start_date: monthStart,
                  end_date: monthEnd,
                });
                const { data } = await api.get<AdSpendWeeklyGrid[]>(
                  `/ads/spend/weekly-grid/range?${params.toString()}`,
                );
                return data;
              },
            });
      monthGrid = consolidateAdsRangeRows(rawMonthGrid, monthStart, monthEnd);
      const search = selectedProduct.trim().toLowerCase();
      if (search) {
        monthGrid = monthGrid.filter((row) =>
          [row.product_name, row.product_sku, formatMarketplaceLabel(row.marketplace ?? row.channel), ...(row.member_skus ?? [])]
            .some((value) => value?.toLowerCase().includes(search)),
        );
      }
    } catch (err) {
      console.error('Erro ao carregar dados do mês atual para exportação:', err);
      toast.error('Não foi possível carregar o mês atual completo; usando os dados em tela.');
      monthGrid = activeData;
    }

    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();

    const darkBg: ExcelJSType.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    const whiteBold: Partial<ExcelJSType.Font> = { color: { argb: 'FFFFFFFF' }, bold: true, size: 11 };
    const summaryBg: ExcelJSType.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    const getMarketplaceStyle = (channel?: string | null): { fill: ExcelJSType.FillPattern; font: Partial<ExcelJSType.Font> } => {
      const code = (channel || '').trim().toUpperCase();
      if (code === 'ML') {
        return {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFACC15' } },
          font: { color: { argb: 'FF0F172A' }, bold: true, size: 11 },
        };
      }
      if (code === 'SHOPEE') {
        return {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEE4D2D' } },
          font: { color: { argb: 'FFFFFFFF' }, bold: true, size: 11 },
        };
      }
      if (code === 'TIKTOK') {
        return {
          fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111827' } },
          font: { color: { argb: 'FFFFFFFF' }, bold: true, size: 11 },
        };
      }
      return {
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } },
        font: whiteBold,
      };
    };
    const greenBg: ExcelJSType.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF86EFAC' } };
    const yellowBg: ExcelJSType.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } };
    const redBg: ExcelJSType.FillPattern = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCA5A5' } };

    const headers = ['Produto', 'Canal', 'Gasto', 'Vendas ADS', 'Vendas Total', 'ACOS', 'TACOS'];
    const weeklyStartCol = 9;
    const weeklyHeaders = ['Produto', 'Canal', 'Gasto Total', 'Vendas ADS', 'Vendas Totais', 'ACOS Médio', 'TACOS Médio'];

    // === ABA "Dados" (hidden data source) ===
    const wsDados = workbook.addWorksheet('Dados');
    wsDados.state = 'hidden';

    const dayOptions = periodDates.map((dayDate) =>
      `${getWeekdayFull(dayDate)} ${formatDateLabel(dayDate)}`.trim(),
    );
    const endDataCol = buildExcelColumnName(2 + periodDates.length * 7);

    dayOptions.forEach((dayStr, i) => {
      const startCol = 3 + (i * 7);
      wsDados.getRow(1).getCell(startCol).value = dayStr;
    });

    const listStartRow = activeData.length + 4;
    dayOptions.forEach((dayStr, i) => {
      wsDados.getRow(listStartRow + i).getCell(1).value = dayStr;
    });
    const listEndRow = listStartRow + dayOptions.length - 1;

    const categories = new Map<string, { row: typeof activeData[0], originalIndex: number }[]>([
      ['Geral', []],
      ['Shopee', []],
      ['Mercado Livre', []],
      ['TikTok', []],
    ]);

    activeData.forEach((row, pIdx) => {
      const dr = wsDados.getRow(pIdx + 2);
      const title = row.product_name || row.group_code || row.product_sku;
      dr.getCell(1).value = title;
      dr.getCell(2).value = row.marketplace || row.channel || '-';

      const dayByDate = new Map(row.days.map((d) => [d.date, d]));

      periodDates.forEach((dayDate, dayIdx) => {
        const day = dayByDate.get(dayDate);
        const startCol = 3 + (dayIdx * 7);
        if (day) {
          dr.getCell(startCol).value = day.spent;
          dr.getCell(startCol + 1).value = day.orders_with_ads;
          dr.getCell(startCol + 2).value = day.total_orders || 0;

          dr.getCell(startCol + 3).value = day.acos != null ? day.acos / 100 : '--';
          dr.getCell(startCol + 4).value = day.tacos != null ? day.tacos / 100 : '--';

          const adsRev = day.revenue;
          const totRev = day.total_sales_revenue ?? 0;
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

      const entry = { row, originalIndex: pIdx };
      categories.get('Geral')!.push(entry);

      const mkt = (row.marketplace || row.channel || '').trim().toUpperCase();
      if (mkt === 'SHOPEE') {
        categories.get('Shopee')!.push(entry);
      } else if (mkt === 'ML') {
        categories.get('Mercado Livre')!.push(entry);
      } else if (mkt === 'TIKTOK') {
        categories.get('TikTok')!.push(entry);
      }
    });

    const tabColors: Record<string, string> = {
      'Shopee': 'FFEE4D2D',
      'Mercado Livre': 'FFFACC15',
      'TikTok': 'FF111827',
    };

    categories.forEach((items, categoryName) => {
      const tabColor = tabColors[categoryName];
      const wsConsulta = workbook.addWorksheet(
        categoryName,
        tabColor ? { properties: { tabColor: { argb: tabColor } } } : undefined,
      );

      if (items.length === 0) {
        wsConsulta.getRow(1).getCell(1).value = 'Sem dados para este canal no período.';
        wsConsulta.getColumn(1).width = 40;
        return;
      }

      wsConsulta.getRow(1).getCell(1).value = '🔽 SELECIONE O DIA:';
      wsConsulta.getRow(1).getCell(1).font = { bold: true, size: 12 };
      const selectorCell = wsConsulta.getRow(1).getCell(2);
      selectorCell.value = dayOptions[0];
      selectorCell.font = { bold: true, size: 12, color: { argb: 'FF1D4ED8' } };
      selectorCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };

      selectorCell.dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: [`=Dados!$A$${listStartRow}:$A$${listEndRow}`],
        showErrorMessage: true,
        errorTitle: 'Dia inválido',
        error: 'Selecione um dia da lista.',
      };

      wsConsulta.getRow(1).getCell(weeklyStartCol).value = isSingleWeekRange ? '📊 RESUMO SEMANAL' : '📊 RESUMO DO PERÍODO';
      wsConsulta.getRow(1).getCell(weeklyStartCol).font = { bold: true, size: 14 };

      const cr = 3;
      const hRow = wsConsulta.getRow(cr);

      headers.forEach((h, i) => {
        const c = hRow.getCell(i + 1);
        c.value = h;
        c.font = whiteBold;
        c.fill = darkBg;
        c.alignment = { horizontal: 'center' };
      });

      weeklyHeaders.forEach((h, i) => {
        const c = hRow.getCell(weeklyStartCol + i);
        c.value = h;
        c.font = whiteBold;
        c.fill = darkBg;
        c.alignment = { horizontal: 'center' };
      });

      wsConsulta.getColumn(50).hidden = true;
      wsConsulta.getColumn(51).hidden = true;

      const numRows = items.length;
      let wTotalSpent = 0;
      let wTotalSalesAds = 0;
      let wTotalOrders = 0;
      let wTotalAdsRevenue = 0;
      let wTotalRevenue = 0;

      items.forEach((item, pIdx) => {
        const { row, originalIndex } = item;
        const rowNum = cr + 1 + pIdx;
        const dr = wsConsulta.getRow(rowNum);
        const title = row.product_name || row.group_code || row.product_sku;

        dr.getCell(1).value = title;
        dr.getCell(2).value = row.marketplace || row.channel || '-';

        const matchFormula = `MATCH($B$1, Dados!$C$1:$${endDataCol}$1, 0)`;
        dr.getCell(3).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 0)` };
        dr.getCell(3).numFmt = '"R$" #,##0.00';

        dr.getCell(4).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 1)` };
        dr.getCell(5).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 2)` };
        dr.getCell(6).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 3)` };
        dr.getCell(6).numFmt = '0.0%';
        dr.getCell(7).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 4)` };
        dr.getCell(7).numFmt = '0.0%';

        dr.getCell(50).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 5)` };
        dr.getCell(51).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 6)` };

        const bg = pIdx % 2 === 0 ? 'FFF8FAFC' : 'FFF1F5F9';
        for (let c = 1; c <= 7; c++) {
          if (!dr.getCell(c).fill || (dr.getCell(c).fill as ExcelJSType.FillPattern).fgColor === undefined) {
            dr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
          }
          if (c >= 2) dr.getCell(c).alignment = { horizontal: 'center' };
        }

        const totalSpent = row.weekly_spent ?? row.days.reduce((s, d) => s + (d?.spent || 0), 0);
        const totalSales = row.total_orders_with_ads ?? row.days.reduce((s, d) => s + (d?.orders_with_ads || 0), 0);
        const totalOrders = row.total_orders ?? row.days.reduce((s, d) => s + (d?.total_orders || 0), 0);
        const wAvgAcos = row.weekly_acos;
        const wAvgTacos = row.weekly_tacos;

        const rowAdsRevenue = row.weekly_revenue;
        const rowTotalRevenue = row.weekly_total_sales_revenue ?? 0;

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
          if (!dr.getCell(c).fill || (dr.getCell(c).fill as ExcelJSType.FillPattern).fgColor === undefined) {
            dr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
          }
          if (c >= weeklyStartCol + 1) dr.getCell(c).alignment = { horizontal: 'center' };
        }
      });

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

      sumRow.getCell(weeklyStartCol).value = isSingleWeekRange ? 'TOTAL DA SEMANA' : 'TOTAL DO PERÍODO';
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

      let wCr = sumRowNum + 3;
      wsConsulta.getRow(wCr).getCell(1).value = isSingleWeekRange ? '📊 DETALHAMENTO DA SEMANA' : '📊 DETALHAMENTO DIÁRIO DO PERÍODO';
      wsConsulta.getRow(wCr).getCell(1).font = { bold: true, size: 14 };
      wCr += 2;

      const maxProductsPerTable = 3;
      const chunks: typeof items[] = [];
      for (let i = 0; i < items.length; i += maxProductsPerTable) {
        chunks.push(items.slice(i, i + maxProductsPerTable));
      }

      chunks.forEach((chunk, chunkIdx) => {
        if (chunkIdx > 0) wCr += 2;

        const superRow = wsConsulta.getRow(wCr);
        superRow.getCell(1).value = 'Dia';
        superRow.getCell(1).fill = darkBg;
        superRow.getCell(1).font = whiteBold;
        superRow.getCell(1).border = { right: { style: 'medium', color: { argb: 'FFFFFFFF' } } };

        let wCol = 2;
        chunk.forEach(({ row }) => {
          const startCol = wCol;
          const endCol = wCol + 4;
          wsConsulta.mergeCells(wCr, startCol, wCr, endCol);
          const title = row.product_name || row.group_code || row.product_sku;
          const rawChannel = row.marketplace || row.channel;
          const mktLabel = formatMarketplaceLabel(rawChannel);
          const mktStyle = getMarketplaceStyle(rawChannel);
          const cell = superRow.getCell(startCol);
          cell.value = `${title} — ${mktLabel}`;
          cell.alignment = { horizontal: 'center' };
          cell.font = mktStyle.font;
          for (let c = startCol; c <= endCol; c++) {
            superRow.getCell(c).fill = mktStyle.fill;
            superRow.getCell(c).border = {
              left: c === startCol ? { style: 'medium', color: { argb: 'FFFFFFFF' } } : undefined,
              right: c === endCol ? { style: 'medium', color: { argb: 'FFFFFFFF' } } : undefined,
            };
          }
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

        periodDates.forEach((wDayDate) => {
          const dataRow = wsConsulta.getRow(wCr);
          dataRow.getCell(1).value = `${getWeekdayShort(wDayDate)} ${formatDateLabel(wDayDate)}`;

          let dc = 2;
          chunk.forEach(({ row }) => {
            const wDay = row.days.find((d) => d.date === wDayDate);
            if (wDay) {
              dataRow.getCell(dc).value = wDay.spent;
              dataRow.getCell(dc).numFmt = '"R$" #,##0.00';
              dataRow.getCell(dc + 1).value = wDay.orders_with_ads;
              dataRow.getCell(dc + 2).value = wDay.total_orders;
              dataRow.getCell(dc + 3).value = getAcosDisplay(wDay.acos);
              if (wDay.acos != null) {
                if (wDay.acos < 5) dataRow.getCell(dc + 3).fill = greenBg;
                else if (wDay.acos < 7) dataRow.getCell(dc + 3).fill = yellowBg;
                else dataRow.getCell(dc + 3).fill = redBg;
              }
              if (wDay.spent > 0 && wDay.orders_with_ads === 0) dataRow.getCell(dc + 3).fill = redBg;

              dataRow.getCell(dc + 4).value = getAcosDisplay(wDay.tacos);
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
    });

    // === Helper compartilhado para renderizar faixas diárias (01, 02, 03...) do mês atual ===
    const monthDates = enumerateDatesInRange(monthStart, monthEnd);
    const monthLabel = new Date(`${monthStart}T12:00:00`)
      .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
      .toUpperCase();

    type DailyBlockSeries = {
      header: string;
      channelCode?: string | null;
      byDate: Map<string, {
        spent: number;
        adsOrders: number;
        totalOrders: number;
        adsRevenue: number;
        totalRevenue: number;
        acos?: number | null;
        tacos?: number | null;
      }>;
      totalSpent: number;
      totalAdsOrders: number;
      totalOrders: number;
      totalAdsRevenue: number;
      totalSalesRevenue: number;
    };

    const writeDailyBlockStrip = (
      ws: ExcelJSType.Worksheet,
      startRow: number,
      blocks: DailyBlockSeries[],
    ): number => {
      let rowCursor = startRow;
      const superRow = ws.getRow(rowCursor);
      superRow.getCell(1).value = 'Dia';
      superRow.getCell(1).fill = darkBg;
      superRow.getCell(1).font = whiteBold;
      superRow.getCell(1).border = { right: { style: 'medium', color: { argb: 'FFFFFFFF' } } };

      let wCol = 2;
      blocks.forEach((blk) => {
        const startCol = wCol;
        const endCol = wCol + 4;
        ws.mergeCells(rowCursor, startCol, rowCursor, endCol);
        const mktStyle = getMarketplaceStyle(blk.channelCode);
        const cell = superRow.getCell(startCol);
        cell.value = blk.header;
        cell.alignment = { horizontal: 'center' };
        cell.font = mktStyle.font;
        for (let c = startCol; c <= endCol; c++) {
          superRow.getCell(c).fill = mktStyle.fill;
          superRow.getCell(c).border = {
            left: c === startCol ? { style: 'medium', color: { argb: 'FFFFFFFF' } } : undefined,
            right: c === endCol ? { style: 'medium', color: { argb: 'FFFFFFFF' } } : undefined,
          };
        }
        wCol = endCol + 1;
      });
      rowCursor++;

      const subRow = ws.getRow(rowCursor);
      subRow.getCell(1).value = '';
      let sc = 2;
      blocks.forEach(() => {
        const labels = ['Gasto', 'Vendas por Ads', 'Vendas Totais', 'ACOS', 'TACOS'];
        labels.forEach((lbl, offset) => {
          subRow.getCell(sc + offset).value = lbl;
          subRow.getCell(sc + offset).font = { bold: true, size: 9 };
          subRow.getCell(sc + offset).alignment = { horizontal: 'center' };
        });
        sc += 5;
      });
      rowCursor++;

      const dataStartRow = rowCursor;
      monthDates.forEach((mDate, dIdx) => {
        const dataRow = ws.getRow(rowCursor);
        const rowBg = dIdx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
        dataRow.getCell(1).value = `${getWeekdayShort(mDate)} ${formatDateLabel(mDate)}`;
        dataRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };

        let dc = 2;
        blocks.forEach((blk) => {
          const day = blk.byDate.get(mDate);
          const spent = day?.spent ?? 0;
          const adsOrders = day?.adsOrders ?? 0;
          const totalOrders = day?.totalOrders ?? 0;
          const adsRev = day?.adsRevenue ?? 0;
          const totRev = day?.totalRevenue ?? 0;

          const acosDec =
            day?.acos != null
              ? day.acos / 100
              : adsRev > 0
                ? spent / adsRev
                : null;
          const tacosDec =
            day?.tacos != null
              ? day.tacos / 100
              : totRev > 0
                ? spent / totRev
                : null;

          for (let offset = 0; offset < 5; offset++) {
            dataRow.getCell(dc + offset).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
            dataRow.getCell(dc + offset).alignment = { horizontal: 'center' };
          }

          dataRow.getCell(dc).value = spent;
          dataRow.getCell(dc).numFmt = '"R$" #,##0.00';
          dataRow.getCell(dc + 1).value = adsOrders;
          dataRow.getCell(dc + 2).value = totalOrders;

          dataRow.getCell(dc + 3).value = acosDec != null ? acosDec : '--';
          dataRow.getCell(dc + 3).numFmt = '0.0%';
          if (acosDec != null) {
            const acosPct = acosDec * 100;
            if (acosPct < 5) dataRow.getCell(dc + 3).fill = greenBg;
            else if (acosPct < 7) dataRow.getCell(dc + 3).fill = yellowBg;
            else dataRow.getCell(dc + 3).fill = redBg;
          } else if (spent > 0 && adsOrders === 0) {
            dataRow.getCell(dc + 3).fill = redBg;
          }

          dataRow.getCell(dc + 4).value = tacosDec != null ? tacosDec : '--';
          dataRow.getCell(dc + 4).numFmt = '0.0%';
          if (tacosDec != null) {
            const tacosPct = tacosDec * 100;
            if (tacosPct < 3) dataRow.getCell(dc + 4).fill = greenBg;
            else if (tacosPct < 5) dataRow.getCell(dc + 4).fill = yellowBg;
            else dataRow.getCell(dc + 4).fill = redBg;
          } else if (spent > 0 && totalOrders === 0) {
            dataRow.getCell(dc + 4).fill = redBg;
          }

          dc += 5;
        });
        rowCursor++;
      });

      const dataEndRow = rowCursor - 1;
      const totRow = ws.getRow(rowCursor);
      totRow.getCell(1).value = 'TOTAL DO MÊS';
      totRow.getCell(1).fill = summaryBg;
      totRow.getCell(1).font = { bold: true };

      let tc = 2;
      blocks.forEach((blk) => {
        const colSpent = buildExcelColumnName(tc);
        const colAds = buildExcelColumnName(tc + 1);
        const colTot = buildExcelColumnName(tc + 2);

        totRow.getCell(tc).value =
          monthDates.length > 0
            ? { formula: `SUM(${colSpent}${dataStartRow}:${colSpent}${dataEndRow})`, result: blk.totalSpent }
            : blk.totalSpent;
        totRow.getCell(tc).numFmt = '"R$" #,##0.00';

        totRow.getCell(tc + 1).value =
          monthDates.length > 0
            ? { formula: `SUM(${colAds}${dataStartRow}:${colAds}${dataEndRow})`, result: blk.totalAdsOrders }
            : blk.totalAdsOrders;

        totRow.getCell(tc + 2).value =
          monthDates.length > 0
            ? { formula: `SUM(${colTot}${dataStartRow}:${colTot}${dataEndRow})`, result: blk.totalOrders }
            : blk.totalOrders;

        const totAcos = blk.totalAdsRevenue > 0 ? blk.totalSpent / blk.totalAdsRevenue : null;
        const totTacos = blk.totalSalesRevenue > 0 ? blk.totalSpent / blk.totalSalesRevenue : null;

        totRow.getCell(tc + 3).value = totAcos != null ? totAcos : '--';
        totRow.getCell(tc + 3).numFmt = '0.0%';
        totRow.getCell(tc + 4).value = totTacos != null ? totTacos : '--';
        totRow.getCell(tc + 4).numFmt = '0.0%';

        for (let offset = 0; offset < 5; offset++) {
          totRow.getCell(tc + offset).fill = summaryBg;
          totRow.getCell(tc + offset).font = { bold: true };
          totRow.getCell(tc + offset).alignment = { horizontal: 'center' };
        }
        if (totAcos != null) {
          const pct = totAcos * 100;
          if (pct < 5) totRow.getCell(tc + 3).fill = greenBg;
          else if (pct < 7) totRow.getCell(tc + 3).fill = yellowBg;
          else totRow.getCell(tc + 3).fill = redBg;
        }
        if (totTacos != null) {
          const pct = totTacos * 100;
          if (pct < 3) totRow.getCell(tc + 4).fill = greenBg;
          else if (pct < 5) totRow.getCell(tc + 4).fill = yellowBg;
          else totRow.getCell(tc + 4).fill = redBg;
        }

        tc += 5;
      });

      return rowCursor + 1;
    };

    // === ABA 1 DO MÊS ATUAL: "Mês - Por Canal" (dia a dia por canal: 01, 02, 03...) ===
    const wsMesCanal = workbook.addWorksheet('Mês - Por Canal', {
      properties: { tabColor: { argb: 'FF2563EB' } },
    });
    wsMesCanal.getRow(1).getCell(1).value = `📊 MÊS ATUAL POR CANAL — ${monthLabel} (${formatDateLabel(monthStart)} a ${formatDateLabel(monthEnd)})`;
    wsMesCanal.getRow(1).getCell(1).font = { bold: true, size: 14 };

    const channelSeriesMap = new Map<string, DailyBlockSeries>([
      ['ML', { header: 'Mercado Livre', channelCode: 'ML', byDate: new Map(), totalSpent: 0, totalAdsOrders: 0, totalOrders: 0, totalAdsRevenue: 0, totalSalesRevenue: 0 }],
      ['SHOPEE', { header: 'Shopee', channelCode: 'SHOPEE', byDate: new Map(), totalSpent: 0, totalAdsOrders: 0, totalOrders: 0, totalAdsRevenue: 0, totalSalesRevenue: 0 }],
      ['TIKTOK', { header: 'TikTok', channelCode: 'TIKTOK', byDate: new Map(), totalSpent: 0, totalAdsOrders: 0, totalOrders: 0, totalAdsRevenue: 0, totalSalesRevenue: 0 }],
    ]);

    monthGrid.forEach((row) => {
      const code = (row.marketplace || row.channel || 'GLOBAL').trim().toUpperCase();
      if (!channelSeriesMap.has(code)) {
        channelSeriesMap.set(code, {
          header: formatMarketplaceLabel(row.marketplace ?? row.channel),
          channelCode: code,
          byDate: new Map(),
          totalSpent: 0,
          totalAdsOrders: 0,
          totalOrders: 0,
          totalAdsRevenue: 0,
          totalSalesRevenue: 0,
        });
      }
      const series = channelSeriesMap.get(code)!;
      series.totalSpent += Number(row.weekly_spent ?? row.days.reduce((s, d) => s + (d?.spent || 0), 0));
      series.totalAdsOrders += Number(row.total_orders_with_ads ?? row.days.reduce((s, d) => s + (d?.orders_with_ads || 0), 0));
      series.totalOrders += Number(row.total_orders ?? row.days.reduce((s, d) => s + (d?.total_orders || 0), 0));
      series.totalAdsRevenue += Number(row.weekly_revenue ?? row.days.reduce((s, d) => s + (d?.revenue || 0), 0));
      series.totalSalesRevenue += Number(row.weekly_total_sales_revenue ?? row.days.reduce((s, d) => s + (d?.total_sales_revenue || 0), 0));

      row.days.forEach((d) => {
        if (!d?.date) return;
        const prev = series.byDate.get(d.date) ?? {
          spent: 0,
          adsOrders: 0,
          totalOrders: 0,
          adsRevenue: 0,
          totalRevenue: 0,
        };
        prev.spent += Number(d.spent || 0);
        prev.adsOrders += Number(d.orders_with_ads || 0);
        prev.totalOrders += Number(d.total_orders || 0);
        prev.adsRevenue += Number(d.revenue || 0);
        prev.totalRevenue += Number(d.total_sales_revenue || 0);
        series.byDate.set(d.date, prev);
      });
    });

    const channelBlocks = Array.from(channelSeriesMap.values());
    let canalCursor = 3;
    for (let i = 0; i < channelBlocks.length; i += 3) {
      if (i > 0) canalCursor += 2;
      canalCursor = writeDailyBlockStrip(wsMesCanal, canalCursor, channelBlocks.slice(i, i + 3));
    }

    wsMesCanal.columns.forEach((c) => { c.width = 16; });
    wsMesCanal.getColumn(1).width = 22;

    // === ABA 2 DO MÊS ATUAL: "Mês - Por Produto" (mesmo produto lado a lado: Shopee | TikTok | Mercado Livre, dia 01, 02, 03...) ===
    const wsMesProduto = workbook.addWorksheet('Mês - Por Produto', {
      properties: { tabColor: { argb: 'FF0D9488' } },
    });
    wsMesProduto.getRow(1).getCell(1).value = `📊 MÊS ATUAL POR PRODUTO — ${monthLabel} (${formatDateLabel(monthStart)} a ${formatDateLabel(monthEnd)})`;
    wsMesProduto.getRow(1).getCell(1).font = { bold: true, size: 14 };

    const channelOrder = ['SHOPEE', 'TIKTOK', 'ML'];
    const rowsByProduct = new Map<string, AdSpendWeeklyGrid[]>();
    monthGrid.forEach((row) => {
      const prodName = row.product_name || row.group_code || row.product_sku;
      if (!rowsByProduct.has(prodName)) rowsByProduct.set(prodName, []);
      rowsByProduct.get(prodName)!.push(row);
    });

    const orderedProducts = Array.from(rowsByProduct.keys()).sort((a, b) =>
      a.localeCompare(b, 'pt-BR'),
    );

    let prodCursor = 3;
    if (orderedProducts.length === 0) {
      wsMesProduto.getRow(3).getCell(1).value = 'Sem dados no mês atual.';
    } else {
      orderedProducts.forEach((prodName, pIdx) => {
        if (pIdx > 0) prodCursor += 2;
        const prodRows = [...(rowsByProduct.get(prodName) ?? [])].sort((a, b) => {
          const codeA = (a.marketplace || a.channel || 'GLOBAL').trim().toUpperCase();
          const codeB = (b.marketplace || b.channel || 'GLOBAL').trim().toUpperCase();
          const idxA = channelOrder.indexOf(codeA);
          const idxB = channelOrder.indexOf(codeB);
          if (idxA !== -1 || idxB !== -1) {
            return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
          }
          return formatMarketplaceLabel(a.marketplace ?? a.channel).localeCompare(
            formatMarketplaceLabel(b.marketplace ?? b.channel),
            'pt-BR',
          );
        });

        const productBlocks: DailyBlockSeries[] = prodRows.map((row) => {
          const code = (row.marketplace || row.channel || 'GLOBAL').trim().toUpperCase();
          const mktLabel = formatMarketplaceLabel(row.marketplace ?? row.channel);
          const byDate: DailyBlockSeries['byDate'] = new Map();
          row.days.forEach((d) => {
            if (!d?.date) return;
            byDate.set(d.date, {
              spent: Number(d.spent || 0),
              adsOrders: Number(d.orders_with_ads || 0),
              totalOrders: Number(d.total_orders || 0),
              adsRevenue: Number(d.revenue || 0),
              totalRevenue: Number(d.total_sales_revenue || 0),
              acos: d.acos,
              tacos: d.tacos,
            });
          });
          return {
            header: `${prodName} — ${mktLabel}`,
            channelCode: code,
            byDate,
            totalSpent: Number(row.weekly_spent ?? row.days.reduce((s, d) => s + (d?.spent || 0), 0)),
            totalAdsOrders: Number(row.total_orders_with_ads ?? row.days.reduce((s, d) => s + (d?.orders_with_ads || 0), 0)),
            totalOrders: Number(row.total_orders ?? row.days.reduce((s, d) => s + (d?.total_orders || 0), 0)),
            totalAdsRevenue: Number(row.weekly_revenue ?? row.days.reduce((s, d) => s + (d?.revenue || 0), 0)),
            totalSalesRevenue: Number(row.weekly_total_sales_revenue ?? row.days.reduce((s, d) => s + (d?.total_sales_revenue || 0), 0)),
          };
        });

        for (let i = 0; i < productBlocks.length; i += 3) {
          if (i > 0) prodCursor += 2;
          prodCursor = writeDailyBlockStrip(wsMesProduto, prodCursor, productBlocks.slice(i, i + 3));
        }
      });
    }

    wsMesProduto.columns.forEach((c) => { c.width = 16; });
    wsMesProduto.getColumn(1).width = 22;

    const buffer = await workbook.xlsx.writeBuffer();

    if (returnBase64) {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    }

    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(new Blob([buffer]));
    const dStart = new Date(`${activeRange.start}T12:00:00`);
    const dEnd = new Date(`${activeRange.end}T12:00:00`);
    const startFmt = dStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }).replace('/', '-');
    const endFmt = dEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }).replace('/', '-');
    const dataStr = activeRange.start === activeRange.end ? startFmt : `${startFmt} a ${endFmt}`;
    const typeStr = 'Geral';
    link.download = `Ads ${dataStr} ${typeStr}.xlsx`;
    link.click();
  };

  useEffect(() => {
    const handleRequestExcel = async (e: any) => {
      if (typeof e.detail?.callback === 'function') {
        const b64 = await handleExportExcel(true);
        e.detail.callback(b64);
      }
    };
    window.addEventListener('request-ads-excel', handleRequestExcel);
    return () => window.removeEventListener('request-ads-excel', handleRequestExcel);
  }, [filteredGrid, activeRange.start, activeRange.end, isSingleWeekRange]);

  const renderExpandedDay = (row: AdSpendWeeklyGrid, day: AdSpendDailyGrid) => {
    const isOverBudget = day.spent > (day.budget ?? 0)
    const displayAcos = getAcosDisplay(day.acos)
    const displayTacos = getAcosDisplay(day.tacos)
    return (
      <div
        key={day.date}
        className={cn(
          'grid grid-cols-[110px_140px_140px_140px_140px_120px_120px] items-center gap-4 border-b px-4 py-3 last:border-b-0 transition-colors',
          isOverBudget ? 'border-rose-500/20 bg-rose-500/5' : 'border-zinc-200/80 dark:border-zinc-800/80'
        )}
      >
        <div>
          <div className="text-xs font-semibold text-foreground">{getWeekdayShort(day.date)}</div>
          <div className="text-xs font-mono tabular-nums text-muted-foreground">{mounted ? new Date(`${day.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '--/--'}</div>
        </div>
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
        <div>
          <div className="mb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Total</div>
          <div className="flex h-8 items-center justify-end rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-2.5 text-xs font-mono tabular-nums font-bold text-foreground">
            {day.total_orders}
          </div>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">ACOS</div>
          <div className="flex h-8 items-center justify-end rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-2.5 text-xs font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
            {displayAcos}
          </div>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">TACOS</div>
          <div className="flex h-8 items-center justify-end rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-2.5 text-xs font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
            {displayTacos}
          </div>
        </div>
      </div>
    )
  }

  if (isLoading) return <div className="flex h-48 items-center justify-center"><Spinner size="lg" variant="primary" /></div>
  return <div className="w-full space-y-4 text-foreground">

    <Dialog open={nameCampaignOpen} onOpenChange={setNameCampaignOpen}>
      <DialogContent className="max-w-sm bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
        <DialogHeader>
          <DialogTitle>Nome da Campanha</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Nome para {newGroupSkus.length} SKU(s) selecionado(s)</label>
            <Input placeholder="Ex: Campanha Dia das Mães" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">ID Produto Shopee (Opcional)</label>
            <Input placeholder="Ex: 22598098387" value={newGroupShopeeId} onChange={(e) => setNewGroupShopeeId(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => setNameCampaignOpen(false)}>Cancelar</Button>
          <Button variant="default" size="sm" onClick={handleCreateGroupAndAdd} disabled={createGroupMutation.isPending || addGroupItemMutation.isPending || !newGroupName.trim()}>
            {(createGroupMutation.isPending || addGroupItemMutation.isPending) ? <Spinner size="xs" variant="inverted" className="mr-1.5" /> : null}
            Criar e Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
      <DialogContent className="max-w-md bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
        <DialogHeader>
          <DialogTitle>Criar Nova Campanha (Grupo ADS)</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Nome da Campanha</label>
            <Input placeholder="Ex: Campanha Dia das Mães" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">ID Produto Shopee (Opcional)</label>
            <Input placeholder="Ex: 22598098387" value={newGroupShopeeId} onChange={(e) => setNewGroupShopeeId(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">SKUs da Campanha</label>
            <div className="max-h-[200px] overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
              {catalog.filter((c) => !c.is_hidden).map((item) => (
                <div key={item.product_sku} className="flex items-center space-x-2.5 px-3 py-2 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 transition-colors">
                  <Checkbox id={`sku-${item.product_sku}`} size="sm" checked={newGroupSkus.includes(item.product_sku)} onCheckedChange={(checked) => {
                    if (checked === true) setNewGroupSkus([...newGroupSkus, item.product_sku])
                    else setNewGroupSkus(newGroupSkus.filter(s => s !== item.product_sku))
                  }} />
                  <label htmlFor={`sku-${item.product_sku}`} className="text-xs cursor-pointer select-none flex-1 min-w-0">
                    <span className="font-medium text-foreground">{item.erp_name}</span> <span className="text-muted-foreground font-mono text-[11px]">({item.product_sku})</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => setCreateGroupOpen(false)}>Cancelar</Button>
          <Button variant="default" size="sm" onClick={handleCreateGroup} disabled={createGroupMutation.isPending || addGroupItemMutation.isPending || newGroupSkus.length === 0 || !newGroupName.trim()}>
            {(createGroupMutation.isPending || addGroupItemMutation.isPending) ? <Spinner size="xs" variant="inverted" className="mr-1.5" /> : null}
            Criar Campanha
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AdsTableAstryx 
      data={astryxData}
      dateRange={activeRange}
      currentMonday={currentMonday}
      onExportExcel={() => handleExportExcel(false)}
      onImportCsv={() => setShopeeImportOpen(true)}
      onImportTikTok={() => setTiktokImportOpen(true)}
      onImportMercadoLivre={() => setMlImportOpen(true)}
      onNewPlan={() => { if (isAdding) resetPlanForm(); else setIsAdding(true) }}
      onBatchDelete={handleBatchDelete}
      isDeleting={isDeleting}
      onToggleDeleteMode={() => setIsDeleting((prev) => !prev)}
      onDeleteProduct={(item) => item.originalRow && handleProductGroupDelete(item.originalRow)}
      onToggleExpand={toggleProduct}
      renderExpandedRow={(item) => (
        <ProductRowExpanded
          group={item.originalRow}
          isExpanded={true}
          isDeleting={isDeleting}
          selectedForDelete={selectedForDelete}
          activeMarketplace={activeMarketplaces[item.originalRow.id]}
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
      )}
    />

    <ShopeeAdsImportDialog
      open={shopeeImportOpen}
      onOpenChange={setShopeeImportOpen}
    />

    <TikTokAdsImportDialog
      open={tiktokImportOpen}
      onOpenChange={setTiktokImportOpen}
    />

    <MercadoLivreAdsImportDialog
      open={mlImportOpen}
      onOpenChange={setMlImportOpen}
    />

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
}
