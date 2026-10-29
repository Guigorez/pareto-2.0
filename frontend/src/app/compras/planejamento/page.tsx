'use client';

import React, { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
    getOrders, 
    getOperations,
    getOperation, 
    updateOperation, 
    PurchaseOrder, 
    PurchaseItem, 
    ImportOperation, 
    deleteItem, 
    deleteOperationItem, 
    getDefinitiveCosts, 
    DefinitiveCost 
} from '@/api/purchase';
import api from '@/services/api';
import { 
    MoreHorizontal, 
    Plus, 
    Package, 
    Loader2,
    ChevronRight,
    FileText,
    Edit2,
    Trash2,
    DollarSign,
    Receipt,
    Download,
    Save,
    SlidersHorizontal,
    FileSpreadsheet,
    FileCode2,
    BarChart3,
    MapPin,
    Calendar,
    Target,
    Activity,
    Lock,
    Wrench
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import { UnderlineTabs } from '@/components/ui/tabs';
import { NumberTicker } from '@/components/ui/number-ticker';
import { MarginBadge } from '@/components/ui/margin-badge';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { StatusDot } from '@/components/ui/status-dot';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { AddProductDialog } from '@/components/modules/purchases/AddProductDialog';
import { AddSparePartDialog } from '@/components/modules/purchases/AddSparePartDialog';
import { AddLooseSparePartDialog } from '@/components/modules/purchases/AddLooseSparePartDialog';
import { EditDispatchDialog } from '@/components/modules/purchases/EditDispatchDialog';
import { EditPaymentDialog } from '@/components/modules/purchases/EditPaymentDialog';
import { EditDatesDialog } from '@/components/modules/purchases/EditDatesDialog';
import { EditProductDialog } from '@/components/modules/purchases/EditProductDialog';
import { ProductDetailModal } from '@/components/modules/purchases/ProductDetailModal';
import { OperationNotesSidebar } from '@/components/modules/purchases/OperationNotesSidebar';
import OperationDetail from '@/components/modules/purchases/OperationDetail';
import { DocumentPreviewModal } from '@/components/modules/purchases/DocumentPreviewModal';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const STATUS_CONFIG: Record<string, { label: string; badge: string; dot: string; stepIndex: number; colorClass: string }> = {
    planning: { 
        label: 'Planejamento', 
        badge: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
        dot: 'bg-zinc-400',
        stepIndex: 1,
        colorClass: 'bg-zinc-500'
    },
    pending: { 
        label: 'Pendente', 
        badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400',
        stepIndex: 1,
        colorClass: 'bg-slate-500'
    },
    negociacao: { 
        label: 'Negociação', 
        badge: 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400',
        dot: 'bg-amber-500',
        stepIndex: 1,
        colorClass: 'bg-amber-500'
    },
    fabricacao: { 
        label: 'Fabricação', 
        badge: 'bg-orange-500/10 text-orange-600 border-orange-500/20 dark:text-orange-400',
        dot: 'bg-orange-500',
        stepIndex: 2,
        colorClass: 'bg-orange-500'
    },
    estufagem: { 
        label: 'Estufagem', 
        badge: 'bg-amber-600/10 text-amber-700 border-amber-600/20 dark:text-amber-400',
        dot: 'bg-amber-600',
        stepIndex: 3,
        colorClass: 'bg-amber-600'
    },
    embarcado: { 
        label: 'Embarcado', 
        badge: 'bg-sky-500/10 text-sky-600 border-sky-500/20 dark:text-sky-400',
        dot: 'bg-sky-500',
        stepIndex: 4,
        colorClass: 'bg-sky-500'
    },
    transporte: { 
        label: 'Transporte', 
        badge: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400',
        dot: 'bg-blue-500',
        stepIndex: 5,
        colorClass: 'bg-blue-500'
    },
    aduana: { 
        label: 'Aduana', 
        badge: 'bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400',
        dot: 'bg-rose-500',
        stepIndex: 6,
        colorClass: 'bg-rose-500'
    },
    entregue: { 
        label: 'Entregue', 
        badge: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400',
        dot: 'bg-emerald-500',
        stepIndex: 7,
        colorClass: 'bg-emerald-500'
    },
};

export default function PlanningPage() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center min-h-[400px]">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                        <span className="text-xs font-medium">Carregando operação de compras...</span>
                    </div>
                </div>
            }
        >
            <PlanningContent />
        </Suspense>
    );
}

function PlanningContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const operationId = searchParams.get('operationId');
    const orderId = searchParams.get('orderId');
    const currentTab = searchParams.get('tab') || 'overview';

    const [orders, setOrders] = useState<PurchaseOrder[]>([]);
    const [activeOrder, setActiveOrder] = useState<PurchaseOrder | null>(null);
    const [activeOperation, setActiveOperation] = useState<ImportOperation | null>(null);
    const [loading, setLoading] = useState(true);
    const [savingPremissas, setSavingPremissas] = useState(false);
    const [isAddProductOpen, setIsAddProductOpen] = useState(false);
    const [isDispatchDialogOpen, setIsDispatchDialogOpen] = useState(false);
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
    const [isDatesDialogOpen, setIsDatesDialogOpen] = useState(false);
    const [definitiveCosts, setDefinitiveCosts] = useState<DefinitiveCost | null>(null);

    const [isEditProductOpen, setIsEditProductOpen] = useState(false);
    const [editProduct, setEditProduct] = useState<PurchaseItem | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [detailProduct, setDetailProduct] = useState<PurchaseItem | null>(null);
    const [downloadingReport, setDownloadingReport] = useState<string | null>(null);
    const [changingCalculationMode, setChangingCalculationMode] = useState(false);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [previewDocType, setPreviewDocType] = useState<'proforma' | 'commercial-invoice' | 'packing-list' | 'mold'>('proforma');
    const [isSparePartOpen, setIsSparePartOpen] = useState(false);
    const [sparePartTargetProduct, setSparePartTargetProduct] = useState<PurchaseItem | null>(null);
    const [isLooseSparePartOpen, setIsLooseSparePartOpen] = useState(false);

    const handleTabChange = (newTab: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (newTab === 'overview') {
            params.delete('tab');
        } else {
            params.set('tab', newTab);
        }
        router.push(`/compras/planejamento?${params.toString()}`);
    };

    const downloadReport = async (reportKey: string, label: string) => {
        const idToUse = activeOperation?.id || operationId;
        if (!idToUse) return;
        
        setDownloadingReport(reportKey);
        try {
            const res = await api.get(`/reports/operations/${idToUse}/${reportKey}`, {
                responseType: 'blob',
            });
            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${reportKey}_${activeOperation?.name || idToUse}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success(`${label} exportado com sucesso!`);
        } catch {
            toast.error(`Erro ao gerar ${label}. Tente novamente.`);
        } finally {
            setDownloadingReport(null);
        }
    };

    const getItemDisplayName = useCallback((item?: Partial<PurchaseItem> | null): string => {
        if (!item) return "Produto Sem Nome";
        const name = (item.product_name || "").replace(/[\s\u00a0]+/g, ' ').trim();
        if (name) return name;
        const desc = (item.description || "").replace(/[\s\u00a0]+/g, ' ').trim();
        if (desc) return desc;
        const code = (item.product_code || "").replace(/[\s\u00a0]+/g, ' ').trim();
        if (code) return code;
        return "Produto Sem Nome";
    }, []);

    const aggregateItems = useCallback((items: PurchaseItem[]): PurchaseItem[] => {
        const grouped = new Map<string, PurchaseItem>();
        
        items.forEach(item => {
            const displayName = getItemDisplayName(item);
            const key = displayName;

            const itemQty = item.quantity || 0;
            let itemFob = (item.total_fob && item.total_fob > 0)
                ? item.total_fob
                : ((item.unit_fob || 0) * itemQty);
            if (!itemFob && item.variants && item.variants.length > 0) {
                itemFob = item.variants.reduce((acc, v) => acc + ((v.fob_unit_price || 0) * (v.quantity || 0)), 0);
            }
            let itemCbm = (item.total_cbm && item.total_cbm > 0) ? item.total_cbm : 0;
            if (!itemCbm && item.carton_length && item.carton_width && item.carton_height && itemQty > 0) {
                const cbmPerCarton = (item.carton_length * item.carton_width * item.carton_height) / 1_000_000;
                const qpc = item.quantity_per_carton || 1;
                itemCbm = (cbmPerCarton / qpc) * itemQty;
            }

            if (!grouped.has(key)) {
                const clone = JSON.parse(JSON.stringify(item));
                clone.product_name = displayName;
                clone.total_fob = itemFob;
                clone.total_cbm = itemCbm;
                if (clone.variants) {
                    clone.variants.forEach((v: Record<string, unknown>) => {
                        if ((v.margin_no_difal_percent === undefined || v.margin_no_difal_percent === null || v.margin_no_difal_percent === 0) && item.margin_no_difal_percent) {
                            v.margin_no_difal_percent = item.margin_no_difal_percent;
                        }
                    });
                }
                grouped.set(key, clone);
            } else {
                const g = grouped.get(key)!;
                g.quantity = (g.quantity || 0) + itemQty;
                g.total_cbm = (g.total_cbm || 0) + itemCbm;
                g.total_fob = (g.total_fob || 0) + itemFob;
                g.total_import_cost = (g.total_import_cost || 0) + (item.total_import_cost || 0);
                g.final_total_cost = (g.final_total_cost || 0) + (item.final_total_cost || 0);
                
                if (item.variants && item.variants.length > 0) {
                    if (!g.variants) g.variants = [];
                    item.variants.forEach(v => {
                        const existV = g.variants!.find(gv => gv.voltage === v.voltage);
                        if (existV) {
                            existV.quantity = (existV.quantity || 0) + (v.quantity || 0);
                            if ((existV.margin_no_difal_percent === undefined || existV.margin_no_difal_percent === null || existV.margin_no_difal_percent === 0) && v.margin_no_difal_percent) {
                                existV.margin_no_difal_percent = v.margin_no_difal_percent;
                            }
                        } else {
                            const vClone = JSON.parse(JSON.stringify(v));
                            if ((vClone.margin_no_difal_percent === undefined || vClone.margin_no_difal_percent === null || vClone.margin_no_difal_percent === 0) && item.margin_no_difal_percent) {
                                vClone.margin_no_difal_percent = item.margin_no_difal_percent;
                            }
                            g.variants!.push(vClone);
                        }
                    });
                }
            }
        });
        
        const result = Array.from(grouped.values());
        result.forEach(g => {
            if (g.quantity && g.quantity > 0) {
                if (g.total_fob && g.total_fob > 0) {
                    g.unit_fob = g.total_fob / g.quantity;
                }
            }
        });
        return result;
    }, [getItemDisplayName]);

    const applyOperationSnapshot = useCallback((op: ImportOperation) => {
        setActiveOperation(op);
        setOrders(op.containers || []);

        const containers = op.containers || [];
        const rawItems = [...(op.items || []), ...containers.flatMap(c => c.items || [])];
        const allItems = aggregateItems(rawItems);
        const total_products_value = rawItems.reduce(
            (acc, item) => acc + (item.total_fob || ((item.quantity || 0) * (item.unit_fob || 0)) || 0),
            0,
        );

        setActiveOrder({
            id: -1,
            operation_id: op.id,
            name: op.name || 'Visão Geral',
            items: allItems,
            total_products_value,
        } as PurchaseOrder);
    }, [aggregateItems]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            if (orderId) {
                const data = await getOrders();
                setOrders(data);
                const found = data.find(o => o.id === parseInt(orderId));
                setActiveOrder(found || data[data.length - 1]);
                const opId = found?.operation_id || data[data.length - 1]?.operation_id;
                if (opId) {
                    try {
                        const costsPromise = getDefinitiveCosts(opId).catch((error) => {
                            console.error("Failed to fetch definitive costs", error);
                            return null;
                        });
                        const [op, costs] = await Promise.all([
                            getOperation(opId),
                            costsPromise,
                        ]);
                        setActiveOperation(op);
                        setDefinitiveCosts(costs);
                    } catch (e) {
                        console.error("Failed to fetch operation or definitive costs for order", e);
                    }
                }
            } else if (operationId) {
                const parsedOperationId = parseInt(operationId);
                const costsPromise = getDefinitiveCosts(parsedOperationId).catch((error) => {
                    console.error("Failed to fetch definitive costs", error);
                    return null;
                });
                const [op, costs] = await Promise.all([
                    getOperation(parsedOperationId),
                    costsPromise,
                ]);
                applyOperationSnapshot(op);
                setDefinitiveCosts(costs);
            } else {
                const allOps = await getOperations();
                if (allOps && allOps.length > 0) {
                    const firstOp = allOps[0];
                    const costsPromise = getDefinitiveCosts(firstOp.id).catch(() => null);
                    const [op, costs] = await Promise.all([
                        getOperation(firstOp.id),
                        costsPromise,
                    ]);
                    applyOperationSnapshot(op);
                    setDefinitiveCosts(costs);
                }
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [applyOperationSnapshot, operationId, orderId]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Listen for save events from OperationDetail
    useEffect(() => {
        const handleSaveStatus = (event: Event) => {
            const detail = (event as CustomEvent<boolean>).detail;
            setSavingPremissas(Boolean(detail));
        };
        const handleCostsUpdated = (event: Event) => {
            const updated = (event as CustomEvent<DefinitiveCost>).detail;
            if (updated) {
                setDefinitiveCosts(updated);
            }
        };
        window.addEventListener('operation-saving-status', handleSaveStatus);
        window.addEventListener('operation-definitive-costs-updated', handleCostsUpdated);
        return () => {
            window.removeEventListener('operation-saving-status', handleSaveStatus);
            window.removeEventListener('operation-definitive-costs-updated', handleCostsUpdated);
        };
    }, []);

    const hasDefinitiveCosts = useMemo(() => {
        if (!definitiveCosts) return false;
        const dynamicTotal = Object.values(definitiveCosts.dynamic_costs || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
        const standardTotal = 
            (Number(definitiveCosts.ii_value) || 0) +
            (Number(definitiveCosts.ipi_value) || 0) +
            (Number(definitiveCosts.pis_value) || 0) +
            (Number(definitiveCosts.cofins_value) || 0) +
            (Number(definitiveCosts.siscomex_value) || 0) +
            (Number(definitiveCosts.icms_value) || 0) +
            (Number(definitiveCosts.afrmm_value) || 0) +
            (Number(definitiveCosts.armazenagem_dtc) || 0) +
            (Number(definitiveCosts.armazenagem_clif) || 0) +
            (Number(definitiveCosts.transporte_dtc) || 0) +
            (Number(definitiveCosts.scanner_ioa) || 0) +
            (Number(definitiveCosts.honorarios_despacho) || 0) +
            (Number(definitiveCosts.emissao_li) || 0) +
            (Number(definitiveCosts.taxa_li) || 0) +
            (Number(definitiveCosts.sda_value) || 0) +
            (Number(definitiveCosts.transporte_value) || 0) +
            (Number(definitiveCosts.tarifas_bancarias) || 0) +
            (Number(definitiveCosts.inmetro_value) || 0) +
            (Number(definitiveCosts.recebimento_lisa) || 0) +
            (Number(definitiveCosts.inspecao_qima) || 0) +
            (Number(definitiveCosts.produtos_pi) || 0) +
            (Number(definitiveCosts.produtos_mold) || 0) +
            (Number(definitiveCosts.frete_gnh_value) || 0);
        return (dynamicTotal + standardTotal) > 0;
    }, [definitiveCosts]);

    async function handleCalculationModeChange(mode: string) {
        if (!activeOperation || changingCalculationMode || activeOperation.calculation_mode === mode) return;

        if (mode === 'preco_definitivo' && !hasDefinitiveCosts) {
            toast.error('Não é possível ativar o Preço Definitivo: nenhum custo definitivo cadastrado.');
            return;
        }

        const previousOperation = activeOperation;
        const previousOrders = orders;
        const previousActiveOrder = activeOrder;
        setChangingCalculationMode(true);
        setActiveOperation((current) => current ? { ...current, calculation_mode: mode } : current);

        try {
            const updatedOperation = await updateOperation(activeOperation.id, { calculation_mode: mode });
            applyOperationSnapshot(updatedOperation);
            toast.success('Base de cálculo atualizada!');
        } catch (error: unknown) {
            setActiveOperation(previousOperation);
            setOrders(previousOrders);
            setActiveOrder(previousActiveOrder);
            console.error(error);
            const msg = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Erro ao atualizar base de cálculo';
            toast.error(msg);
        } finally {
            setChangingCalculationMode(false);
        }
    }

    async function handleDeleteProduct(productName: string) {
        if (!activeOperation && !orderId) return;
        if (!confirm(`Deseja realmente excluir o produto "${productName}"?`)) return;

        setLoading(true);
        try {
            if (activeOperation) {
                const uniqueItemIds = new Set<number>();

                (activeOperation.items || []).forEach(item => {
                    if (item.id && (getItemDisplayName(item) === productName || item.product_name === productName)) {
                        uniqueItemIds.add(item.id);
                    }
                });

                (activeOperation.containers || []).forEach(container => {
                    (container.items || []).forEach(item => {
                        if (item.id && (getItemDisplayName(item) === productName || item.product_name === productName)) {
                            uniqueItemIds.add(item.id);
                        }
                    });
                });

                (activeOrder?.items || []).forEach(item => {
                    if (item.id && (getItemDisplayName(item) === productName || item.product_name === productName)) {
                        uniqueItemIds.add(item.id);
                    }
                });

                for (const itemId of Array.from(uniqueItemIds)) {
                    try {
                        await deleteOperationItem(activeOperation.id, itemId);
                    } catch (err: unknown) {
                        const status = (err as { response?: { status?: number } })?.response?.status;
                        if (status !== 404) {
                            throw err;
                        }
                    }
                }
            } else if (orderId && activeOrder) {
                const uniqueItemIds = new Set<number>();
                (activeOrder.items || []).forEach(item => {
                    if (item.id && (getItemDisplayName(item) === productName || item.product_name === productName)) {
                        uniqueItemIds.add(item.id);
                    }
                });

                for (const itemId of Array.from(uniqueItemIds)) {
                    try {
                        await deleteItem(activeOrder.id, itemId);
                    } catch (err: unknown) {
                        const status = (err as { response?: { status?: number } })?.response?.status;
                        if (status !== 404) {
                            throw err;
                        }
                    }
                }
            }
            toast.success(`Produto "${productName}" excluído com sucesso!`);
            await loadData();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao excluir o produto');
        } finally {
            setLoading(false);
        }
    }

    if (loading) {
        return (
            <div className="w-full min-h-[400px] flex items-center justify-center bg-card rounded-xl border border-border">
                <div className="text-center space-y-3 text-muted-foreground">
                    <Spinner size="lg" className="mx-auto" />
                    <p className="text-xs font-medium">Carregando planejamento da operação...</p>
                </div>
            </div>
        );
    }

    const suppliers = activeOrder?.items 
        ? Array.from(new Set(activeOrder.items.map(item => item.supplier).filter(Boolean)))
        : [];
    const suppliersText = suppliers.length > 0 ? suppliers.join(', ') : 'Ningbo Haus & Fornecedores Globais';

    const statusKey = activeOperation?.status?.toLowerCase() || 'negociacao';
    const statusCfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG.negociacao;

    const total_products_value = activeOrder?.total_products_value || 0;
    const total_cbm = (activeOrder?.items || []).reduce((acc, item) => acc + (item.total_cbm || 0), 0);
    const totalQty = (activeOrder?.items || []).reduce((acc, item) => acc + (item.quantity || 0), 0);
    const totalCost = activeOperation?.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0;

    const progressPct = Math.round((statusCfg.stepIndex / 7) * 100);

    const TABS = [
        { id: 'overview', label: 'Visão Geral', icon: Activity, count: null },
        { id: 'premissas', label: 'Premissas', icon: SlidersHorizontal, count: null },
        { id: 'preco_definitivo', label: 'Preço Definitivo', icon: DollarSign, count: null },
        { id: 'financeiro', label: 'Financeiro', icon: Receipt, count: null },
    ];

    const startDateStr = activeOperation?.date_negociacao 
        ? new Date(activeOperation.date_negociacao).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
        : '10 de Ago';

    const targetDateStr = activeOperation?.date_entregue
        ? new Date(activeOperation.date_entregue).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
        : activeOperation?.date_aduana 
        ? new Date(activeOperation.date_aduana).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
        : '18 de Out, 2026';

    const isDefinitiveMode = activeOperation?.calculation_mode === 'preco_definitivo';

    return (
        <div className={cn(
            "w-full min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] transition-colors",
            isDefinitiveMode ? "bg-emerald-500/[0.015]" : "bg-white"
        )}>
            
            {/* ── 1. Hero Header (Topo Executivo) ── */}
            <div className={cn(
                "pt-2 pb-5 border-b mb-5 transition-colors",
                isDefinitiveMode ? "border-emerald-500/20" : "border-border"
            )}>
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                                {activeOperation?.name || activeOrder?.name || 'Planejamento de Operação'}
                            </h1>

                            {/* Mode Pill Badge */}
                            {isDefinitiveMode ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                                    <StatusDot variant="online" ping size="sm" />
                                    VALORES REAIS
                                </span>
                            ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-muted text-muted-foreground border border-border flex items-center gap-1">
                                    <SlidersHorizontal className="w-2.5 h-2.5" />
                                    PREMISSAS (ESTIMADO)
                                </span>
                            )}
                        </div>

                        {/* Location & Logistical Route Subtitle */}
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1 flex-wrap">
                            <MapPin className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" />
                            <span>
                                {suppliersText} · Origem: Ningbo (CN) ➔ {activeOperation?.dispatch_port || 'Porto de Entrada (BR)'} · Destino: {activeOperation?.dispatch_destination || 'Não informado'}
                            </span>
                        </div>
                    </div>

                    {/* Top Action Buttons */}
                    <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                        {/* XLSX Reports Dropdown */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="bg-card border border-border hover:bg-muted/40 text-foreground cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>Relatórios XLSX</span>
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 text-xs">
                                <DropdownMenuItem 
                                    onClick={() => {
                                        setPreviewDocType('proforma');
                                        setIsPreviewModalOpen(true);
                                    }} 
                                    className="cursor-pointer"
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-blue-600" />
                                    <div className="flex items-center justify-between w-full">
                                        <span className="font-medium">Proforma Invoice (PI)</span>
                                        <span className="text-[9px] bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 font-bold px-1.5 py-0.2 rounded border border-blue-200 dark:border-blue-800 uppercase tracking-wider ml-2">Preview</span>
                                    </div>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => downloadReport('packing-list', 'Packing List (PL)')} disabled={downloadingReport !== null}>
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-emerald-600" />
                                    <span>Packing List (PL)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => downloadReport('spare-parts', 'Detalhes de Peças (Spare Parts)')} disabled={downloadingReport !== null}>
                                    <Wrench className="w-3.5 h-3.5 mr-2 text-emerald-600" />
                                    <span>Detalhes de Peças (Spare Parts)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => downloadReport('commercial-invoice', 'Commercial Invoice (CI)')} disabled={downloadingReport !== null}>
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-amber-600" />
                                    <span>Commercial Invoice (CI)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                    onClick={() => {
                                        setPreviewDocType('mold');
                                        setIsPreviewModalOpen(true);
                                    }} 
                                    className="cursor-pointer"
                                >
                                    <FileCode2 className="w-3.5 h-3.5 mr-2 text-purple-600" />
                                    <div className="flex items-center justify-between w-full">
                                        <span className="font-medium">Proforma Mold (70%)</span>
                                        <span className="text-[9px] bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400 font-bold px-1.5 py-0.2 rounded border border-purple-200 dark:border-purple-800 uppercase tracking-wider ml-2">Preview</span>
                                    </div>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => downloadReport('summary', 'Resumo da Operação')} disabled={downloadingReport !== null} className="cursor-pointer">
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-indigo-600" />
                                    <span>Resumo da Operação</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => downloadReport('unit-cost', 'Custo Unitário')} disabled={downloadingReport !== null} className="cursor-pointer">
                                    <BarChart3 className="w-3.5 h-3.5 mr-2 text-rose-600" />
                                    <span>Custo Unitário por SKU</span>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Edit Dispatch / Operation */}
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsDispatchDialogOpen(true)}
                            className="bg-card border border-border hover:bg-muted/40 text-foreground cursor-pointer"
                        >
                            <Edit2 className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Editar Despacho</span>
                        </Button>

                        {/* Primary Button */}
                        {currentTab === 'premissas' ? (
                            <Button
                                size="sm"
                                onClick={() => window.dispatchEvent(new CustomEvent('operation-trigger-save'))}
                                disabled={savingPremissas}
                                className="bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 cursor-pointer shadow-xs"
                            >
                                {savingPremissas ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                <span>{savingPremissas ? 'Salvando...' : 'Salvar Premissas'}</span>
                            </Button>
                        ) : currentTab === 'preco-definitivo' ? (
                            <Button
                                size="sm"
                                onClick={() => window.dispatchEvent(new CustomEvent('operation-trigger-save'))}
                                disabled={savingPremissas}
                                className="bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer shadow-xs"
                            >
                                {savingPremissas ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                <span>{savingPremissas ? 'Salvando...' : 'Salvar Custos Reais'}</span>
                            </Button>
                        ) : isDefinitiveMode ? (
                            <Button
                                size="sm"
                                disabled
                                title="Carga consolidada no modo Preço Definitivo. Para adicionar novos produtos, alterne para o modo Premissas."
                                className="bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 cursor-not-allowed opacity-80"
                            >
                                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Carga Consolidada</span>
                            </Button>
                        ) : (
                            <Button
                                size="sm"
                                onClick={() => setIsAddProductOpen(true)}
                                className="bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 cursor-pointer transition-all"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Adicionar Produto</span>
                            </Button>
                        )}
                    </div>

                </div>

                {/* ── 2. Inline Key Metrics Row (Faixa Horizontal de Métricas) ── */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-3 gap-x-6 pt-4 mt-4 border-t border-border/70 text-xs">
                    
                    {/* 1. Valor FOB */}
                    <div className={cn(
                        "transition-all",
                        isDefinitiveMode && "p-2 -m-2 rounded-lg bg-emerald-500/5 border border-emerald-500/20"
                    )}>
                        <span className={cn(
                            "text-[10px] font-semibold tracking-wider uppercase flex items-center justify-between",
                            isDefinitiveMode ? "text-emerald-700 dark:text-emerald-400 font-bold" : "text-muted-foreground"
                        )}>
                            <span>Valor FOB (USD)</span>
                            {isDefinitiveMode && (
                                <span className="text-[9px] font-mono font-bold px-1 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">REAL</span>
                            )}
                        </span>
                        <div className={cn(
                            "text-base font-bold font-display tabular-nums mt-0.5",
                            isDefinitiveMode ? "text-emerald-900 dark:text-emerald-200" : "text-foreground"
                        )}>
                            <NumberTicker value={total_products_value} prefix="$ " decimals={2} duration={600} />
                        </div>
                    </div>

                    {/* 2. Custo CIF */}
                    <div className={cn(
                        "transition-all",
                        isDefinitiveMode && "p-2 -m-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30"
                    )}>
                        <span className={cn(
                            "text-[10px] font-semibold tracking-wider uppercase flex items-center justify-between",
                            isDefinitiveMode ? "text-emerald-700 dark:text-emerald-400 font-bold" : "text-muted-foreground"
                        )}>
                            <span>Custo CIF (BRL)</span>
                            {isDefinitiveMode ? (
                                <span className="text-[9px] font-mono font-bold px-1 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">FECHADO</span>
                            ) : (
                                <span className="text-[9px] font-mono text-muted-foreground/70">ESTIMADO</span>
                            )}
                        </span>
                        <div className={cn(
                            "text-base font-bold font-display tabular-nums mt-0.5",
                            isDefinitiveMode ? "text-emerald-800 dark:text-emerald-300" : "text-foreground"
                        )}>
                            <NumberTicker value={totalCost} prefix="R$ " decimals={2} duration={650} />
                        </div>
                    </div>

                    {/* 3. Ocupação do Container */}
                    <div>
                        <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Ocupação Container</span>
                        <div className="text-xs font-mono font-semibold text-foreground mt-1 flex items-center gap-1.5">
                            <span className={cn("font-bold", isDefinitiveMode ? "text-emerald-600" : "text-primary")}>
                                <NumberTicker value={Math.round((total_cbm / 64) * 100)} suffix="%" duration={500} />
                            </span>
                            <span className="text-muted-foreground font-normal">· {total_cbm.toFixed(1)} / 64 m³</span>
                        </div>
                    </div>

                    {/* 4. Previsão de Entrega */}
                    <div>
                        <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Previsão Entrega</span>
                        <div className="text-xs font-semibold text-foreground mt-1 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>{targetDateStr}</span>
                        </div>
                    </div>

                    {/* 5. Cia. Despachante */}
                    <div>
                        <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Despachante</span>
                        {activeOperation?.dispatch_company ? (
                            <div className="text-xs font-semibold text-foreground mt-1 flex items-center gap-1.5 truncate" title={activeOperation.dispatch_company}>
                                <div className="w-4 h-4 rounded-full bg-zinc-800 text-white flex items-center justify-center text-[9px] font-bold shrink-0">
                                    {activeOperation.dispatch_company.trim().charAt(0).toUpperCase()}
                                </div>
                                <span className="truncate">{activeOperation.dispatch_company}</span>
                            </div>
                        ) : (
                            <div className="text-xs font-medium text-muted-foreground mt-1">
                                Não informado
                            </div>
                        )}
                    </div>

                </div>
            </div>

            {/* ── 3. Sub-Navigation Tabs (Underline Tab Bar com Indicador Deslizante) ── */}
            <UnderlineTabs
                tabs={TABS}
                activeTab={currentTab || 'overview'}
                onTabChange={handleTabChange}
                activeColorClass={isDefinitiveMode ? "text-emerald-700 dark:text-emerald-300" : undefined}
                indicatorClassName={isDefinitiveMode ? "bg-emerald-600" : undefined}
                actions={
                    currentTab === 'overview' && activeOperation ? (
                        <div className="flex items-center gap-2 pb-2 sm:pb-0 sm:self-center">
                            <span className="text-xs text-muted-foreground font-medium hidden sm:inline whitespace-nowrap">
                                Base de Cálculo:
                            </span>
                            <div className={cn(
                                "inline-flex items-center h-8 p-1 rounded-lg border transition-all gap-1",
                                isDefinitiveMode ? "bg-emerald-500/10 border-emerald-500/30" : "bg-muted/40 border-border"
                            )}>
                                <button
                                    type="button"
                                    onClick={() => handleCalculationModeChange('premissas')}
                                    disabled={changingCalculationMode}
                                    aria-pressed={!isDefinitiveMode}
                                    className={cn(
                                        "h-full px-2.5 text-xs font-medium rounded-md transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 select-none",
                                        changingCalculationMode && "cursor-wait opacity-70",
                                        !isDefinitiveMode
                                            ? "bg-card text-foreground font-semibold border border-border/50"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                                    <span>Premissas</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleCalculationModeChange('preco_definitivo')}
                                    disabled={changingCalculationMode || !hasDefinitiveCosts}
                                    aria-pressed={isDefinitiveMode}
                                    title={!hasDefinitiveCosts ? "Bloqueado: Preencha e salve os custos na aba Preço Definitivo para habilitar esta base de cálculo." : undefined}
                                    className={cn(
                                        "h-full px-2.5 text-xs font-medium rounded-md transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 select-none",
                                        changingCalculationMode && "cursor-wait opacity-70",
                                        !hasDefinitiveCosts
                                            ? "opacity-40 cursor-not-allowed text-muted-foreground hover:text-muted-foreground"
                                            : "cursor-pointer",
                                        isDefinitiveMode && hasDefinitiveCosts
                                            ? "bg-emerald-600 text-white font-semibold"
                                            : !isDefinitiveMode && hasDefinitiveCosts
                                            ? "text-muted-foreground hover:text-foreground"
                                            : ""
                                    )}
                                >
                                    <Lock className="w-3.5 h-3.5 shrink-0" />
                                    <span>Preço Definitivo</span>
                                </button>
                            </div>
                        </div>
                    ) : null
                }
            />

            {/* ── Mode Notice Banner (Visual Cue Strip) ── */}
            {currentTab === 'overview' && (
                <div className={cn(
                    "flex items-center justify-between px-3.5 py-2 rounded-lg border text-xs mb-6 transition-all",
                    isDefinitiveMode 
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200" 
                        : "bg-muted/20 border-border text-muted-foreground"
                )}>
                    <div className="flex items-center gap-2">
                        {isDefinitiveMode ? (
                            <>
                                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="font-bold text-emerald-800 dark:text-emerald-300">
                                    Modo Preço Definitivo Ativo
                                </span>
                                <span className="hidden md:inline text-emerald-700/80 dark:text-emerald-400/80 text-[11px]">
                                    · Todos os custos CIF, impostos DI e despesas unitárias refletem os valores reais fechados.
                                </span>
                            </>
                        ) : (
                            <>
                                <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
                                <span className="font-semibold text-foreground">
                                    Modo Premissas (Simulação)
                                </span>
                                <span className="hidden md:inline text-muted-foreground text-[11px]">
                                    · Valores estimados conforme premissas e alíquotas padrão da operação.
                                </span>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => handleTabChange(isDefinitiveMode ? 'preco_definitivo' : 'premissas')}
                        className={cn(
                            "text-[11px] font-semibold hover:underline cursor-pointer flex items-center gap-1 shrink-0 ml-2",
                            isDefinitiveMode ? "text-emerald-700 dark:text-emerald-400" : "text-primary"
                        )}
                    >
                        <span>{isDefinitiveMode ? 'Ver Fechamento Real' : 'Ajustar Premissas'}</span>
                        <ChevronRight className="w-3 h-3" />
                    </button>
                </div>
            )}

            {/* ── 4. Main Content Area (Visão Geral / Sub-Views) ── */}
            <div className="w-full">
                
                {currentTab === 'overview' && (
                    <div className="flex flex-col lg:flex-row gap-6 items-start animate-in fade-in-50 duration-200">
                        
                        {/* ── Left Column (Produtos & Ciclo - expande ocupando a largura disponível) ── */}
                        <div className="flex-1 min-w-0 space-y-6 w-full">
                            
                            {/* Card A: Pipeline & Cronograma da Operação (Como o Card PROPOSAL da Referência) */}
                            <div className="bg-card border border-border rounded-lg p-5">
                                
                                <div className="flex items-center justify-between mb-3">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                        Ciclo Operacional & Prazos
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[11px] text-muted-foreground font-medium">
                                            {activeOperation?.containers?.length || 1} Container{(activeOperation?.containers?.length || 1) > 1 ? 's' : ''} (40&apos; HC)
                                        </span>
                                        <span className="text-border text-xs hidden sm:inline">•</span>
                                        <button
                                            type="button"
                                            onClick={() => setIsDatesDialogOpen(true)}
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                            title="Ajustar datas do cronograma"
                                        >
                                            <Calendar className="w-3 h-3 text-muted-foreground" />
                                            <span>Ajustar Datas</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                    <div className="flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Início: {startDateStr}</span>
                                    </div>
                                    <span className="text-border">•</span>
                                    <div className="flex items-center gap-1">
                                        <Target className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Previsão Entrega: {targetDateStr}</span>
                                    </div>
                                </div>

                                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                                    Acompanhamento de fabricação, inspeção de qualidade, estufagem e desembaraço aduaneiro. Total de {(activeOrder?.items || []).length} SKUs e {totalQty.toLocaleString('pt-BR')} unidades.
                                </p>

                                {/* Visual Progress Bar Strip (Inspirada na Barra Verde Listrada da Referência) */}
                                <div className="mt-5 pt-3 border-t border-border">
                                    
                                    <div className="flex items-center justify-between text-xs mb-1.5">
                                        <span className="font-semibold text-foreground text-[11px]">
                                            Etapa {statusCfg.stepIndex} de 7: {statusCfg.label}
                                        </span>
                                        <span className="text-rose-600 dark:text-rose-400 font-semibold text-[11px]">
                                            {statusCfg.stepIndex <= 3 ? 'Aguardando Estufagem' : statusCfg.stepIndex <= 5 ? 'Em Trânsito Internacional' : 'Liberação Aduaneira'}
                                        </span>
                                    </div>

                                    {/* Striped Progress Bar Container */}
                                    <div className="h-7 w-full bg-muted/50 rounded-md overflow-hidden p-0.5 border border-border flex items-center relative">
                                        <div 
                                            className="h-full bg-emerald-500 rounded flex items-center justify-center text-white text-[11px] font-bold px-3 transition-all relative overflow-hidden"
                                            style={{ width: `${Math.max(18, progressPct)}%` }}
                                        >
                                            {/* Striped overlay effect */}
                                            <div className="absolute inset-0 opacity-20 bg-[linear-gradient(45deg,rgba(255,255,255,0.25)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.25)_50%,rgba(255,255,255,0.25)_75%,transparent_75%,transparent)] bg-[length:16px_16px]" />
                                            <span className="relative z-10 truncate">Etapa {statusCfg.stepIndex} de 7</span>
                                        </div>

                                        {/* Target End Milestone Marker */}
                                        <div className="absolute right-3 text-[10px] font-mono font-medium text-muted-foreground">
                                            {targetDateStr}
                                        </div>
                                    </div>

                                    {/* Sub-Legenda & Milestone Nodes */}
                                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-2">
                                        <span>Kick-off · {startDateStr}</span>
                                        <span>Entrega CD · {targetDateStr}</span>
                                    </div>
                                </div>

                            </div>

                            {/* Card B: Produtos & Itens da Carga */}
                            <div className={cn(
                                "bg-card border rounded-lg overflow-hidden transition-all",
                                isDefinitiveMode ? "border-emerald-500/30" : "border-border"
                            )}>
                                
                                {/* Header */}
                                <div className={cn(
                                    "px-4 py-2.5 border-b flex items-center justify-between transition-colors",
                                    isDefinitiveMode ? "bg-emerald-500/10 border-emerald-500/20" : "bg-muted/20 border-border"
                                )}>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                            Produtos & Carga
                                        </h3>
                                        <span className={cn(
                                            "text-[10px] font-mono px-1.5 py-0.2 rounded font-medium",
                                            isDefinitiveMode ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                                        )}>
                                            {(activeOrder?.items || []).length} SKUs · {totalQty.toLocaleString('pt-BR')} un
                                            {isDefinitiveMode && ' · Custos Finais'}
                                        </span>
                                    </div>

                                    {isDefinitiveMode ? (
                                        <span 
                                            className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20"
                                            title="Carga bloqueada para novas adições no modo Preço Definitivo"
                                        >
                                            <Lock className="w-3 h-3 text-emerald-600" />
                                            <span>Carga Fechada</span>
                                        </span>
                                    ) : (
                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setIsLooseSparePartOpen(true)}
                                                className="h-8 text-xs text-muted-foreground hover:text-emerald-600 gap-1 px-2 cursor-pointer"
                                                title="Adicionar peças de reposição avulsas ao contêiner"
                                            >
                                                <Wrench className="w-3.5 h-3.5 text-emerald-500" />
                                                <span>Peças Avulsas</span>
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setIsAddProductOpen(true)}
                                                className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 px-2.5 cursor-pointer"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                <span>Adicionar</span>
                                            </Button>
                                        </div>
                                    )}
                                </div>

                                {/* Table Rows */}
                                <div className="divide-y divide-border">
                                    {(!activeOrder?.items || activeOrder.items.length === 0) ? (
                                        <EmptyState
                                            icon={<Package className="size-6" />}
                                            title="Nenhum produto cadastrado neste pedido"
                                            description="Adicione itens do catálogo ou insira novos produtos diretamente na ordem."
                                            action={
                                                <div className="flex items-center gap-2">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setIsLooseSparePartOpen(true)}
                                                        className="gap-1.5"
                                                    >
                                                        <Wrench className="size-3.5 text-emerald-600" />
                                                        Peças Avulsas
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="soft"
                                                        onClick={() => setIsAddProductOpen(true)}
                                                        className="gap-1.5"
                                                    >
                                                        <Plus className="size-3.5" />
                                                        Adicionar Primeiro Produto
                                                    </Button>
                                                </div>
                                            }
                                        />
                                    ) : (
                                        activeOrder.items.map((item, idx) => {
                                            return (
                                                <div 
                                                    key={idx}
                                                    className="p-3.5 hover:bg-muted/20 transition-colors flex items-center gap-3.5 text-xs group"
                                                >
                                                    {/* Thumbnail */}
                                                    <ProductThumbnail
                                                        src={item.photo_url}
                                                        alt={item.product_name || "Product"}
                                                        size="lg"
                                                    />

                                                    {/* Product Info & Margin Chips */}
                                                    <div className="flex-1 min-w-0 pr-2">
                                                        <div className="flex items-center gap-2 mb-0.5">
                                                            <span className="text-[11px] text-muted-foreground truncate">
                                                                {item.supplier || 'Fornecedor não informado'}
                                                            </span>
                                                            {item.is_spare_part && (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                                                    <Wrench className="w-2.5 h-2.5" /> Peças de Reposição
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="font-semibold text-foreground text-xs truncate" title={item.product_name}>
                                                            {item.product_name}
                                                        </div>
                                                        {item.is_spare_part && item.description && (
                                                            <div className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5 whitespace-pre-line font-mono bg-muted/20 px-1.5 py-0.5 rounded border border-border/40">
                                                                {item.description}
                                                            </div>
                                                        )}

                                                        {/* Margin / Voltage Breakdown */}
                                                        {item.variants && item.variants.length > 0 ? (
                                                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                                                <span className="text-[10px] text-muted-foreground font-medium">MC s/ Difal:</span>
                                                                {[...item.variants].sort((a, b) => (a.voltage || '').localeCompare(b.voltage || '')).map((v, i) => {
                                                                    const marginVal = ((v.margin_no_difal_percent !== undefined && v.margin_no_difal_percent !== null && v.margin_no_difal_percent !== 0)
                                                                        ? v.margin_no_difal_percent
                                                                        : (item.margin_no_difal_percent || 0)) * 100;
                                                                    return (
                                                                        <MarginBadge
                                                                            key={i}
                                                                            value={marginVal}
                                                                        >
                                                                            {v.voltage}: <strong>{marginVal.toFixed(1)}%</strong>
                                                                        </MarginBadge>
                                                                    );
                                                                })}
                                                            </div>
                                                        ) : (item.margin_no_difal_percent !== undefined && item.margin_no_difal_percent !== null) ? (
                                                            <div className="flex items-center gap-1.5 mt-1">
                                                                <span className="text-[10px] text-muted-foreground font-medium">MC s/ Difal:</span>
                                                                <MarginBadge value={(item.margin_no_difal_percent || 0) * 100}>
                                                                    <strong>{((item.margin_no_difal_percent || 0) * 100).toFixed(1)}%</strong>
                                                                </MarginBadge>
                                                            </div>
                                                        ) : null}
                                                    </div>

                                                    {/* Unit FOB Price */}
                                                    <div className="text-right shrink-0">
                                                        <div className="text-[10px] text-muted-foreground mb-0.5">
                                                            {isDefinitiveMode ? 'FOB Real' : 'Preço FOB'}
                                                        </div>
                                                        <div className={cn(
                                                            "font-mono font-semibold tabular-nums",
                                                            isDefinitiveMode ? "text-emerald-800 dark:text-emerald-300" : "text-foreground"
                                                        )}>
                                                            ${((item.unit_fob && item.unit_fob > 0) 
                                                                ? item.unit_fob 
                                                                : ((item.total_fob && item.quantity && item.quantity > 0) ? (item.total_fob / item.quantity) : 0)
                                                            ).toFixed(2)}
                                                        </div>
                                                    </div>

                                                    {/* Quantity */}
                                                    <div className="text-right shrink-0 min-w-[50px]">
                                                        <div className="text-[10px] text-muted-foreground mb-0.5">Qtd</div>
                                                        <div className="font-mono font-semibold text-foreground tabular-nums">
                                                            {item.quantity?.toLocaleString('pt-BR')}
                                                        </div>
                                                    </div>

                                                    {/* Volume */}
                                                    <div className="text-right shrink-0 min-w-[60px]">
                                                        <div className="text-[10px] text-muted-foreground mb-0.5">Volume</div>
                                                        <div className="font-mono font-semibold text-foreground tabular-nums">
                                                            {((item.total_cbm && item.total_cbm > 0)
                                                                ? item.total_cbm
                                                                : (item.carton_length && item.carton_width && item.carton_height && item.quantity
                                                                    ? (((item.carton_length * item.carton_width * item.carton_height) / 1_000_000) / (item.quantity_per_carton || 1)) * item.quantity
                                                                    : 0)
                                                            ).toFixed(2)} m³
                                                        </div>
                                                    </div>

                                                    {/* Actions Menu */}
                                                    <div className="shrink-0 flex items-center">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer">
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" className="text-xs">
                                                                <DropdownMenuItem onClick={() => { setDetailProduct(item); setIsDetailOpen(true); }}>
                                                                    <FileText className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                                                                    <span>Detalhamento Técnico</span>
                                                                </DropdownMenuItem>

                                                                {!item.is_spare_part && !isDefinitiveMode && (
                                                                    <DropdownMenuItem onClick={() => { setSparePartTargetProduct(item); setIsSparePartOpen(true); }} className="cursor-pointer">
                                                                        <Wrench className="w-3.5 h-3.5 mr-2 text-emerald-600" />
                                                                        <span>Peças de Reposição</span>
                                                                    </DropdownMenuItem>
                                                                )}

                                                                {!isDefinitiveMode ? (
                                                                    <>
                                                                        <DropdownMenuItem onClick={() => { setEditProduct(item); setIsEditProductOpen(true); }}>
                                                                            <Edit2 className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                                                                            <span>Editar Produto</span>
                                                                        </DropdownMenuItem>
                                                                        <DropdownMenuSeparator />
                                                                        <DropdownMenuItem 
                                                                            onClick={() => handleDeleteProduct(item.product_name || '')}
                                                                            className="text-rose-600 dark:text-rose-400 focus:text-rose-600 cursor-pointer"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5 mr-2" />
                                                                            <span>Excluir</span>
                                                                        </DropdownMenuItem>
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <DropdownMenuSeparator />
                                                                        <div className="px-2 py-1.5 text-[10px] text-muted-foreground flex items-center gap-1.5 bg-muted/40 rounded">
                                                                            <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
                                                                            <span>Edição bloqueada no Preço Definitivo</span>
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                        </div>

                        {/* ── Right Column (Chat & Diário - 380px fixo alinhado à direita e sticky) ── */}
                        <div className="w-full lg:w-[380px] shrink-0 flex flex-col lg:sticky lg:top-4">
                            
                            {/* Card: Notas & Diário de Bordo da Operação */}
                            {(activeOperation?.id || operationId) && (
                                <OperationNotesSidebar 
                                    operationId={activeOperation?.id || Number(operationId)} 
                                    className="w-full h-[660px] max-h-[calc(100vh-80px)]"
                                />
                            )}

                        </div>

                    </div>
                )}

                {/* ── Sub-Views (Premissas, Preço Definitivo, Financeiro, Arquivos, Notas) ── */}
                {currentTab !== 'overview' && currentTab !== 'produtos' && operationId && (
                    <div className="bg-card border border-border rounded-lg p-6">
                        <OperationDetail 
                            operationId={Number(operationId)} 
                            initialTab={currentTab} 
                        />
                    </div>
                )}

            </div>

            {/* Modals & Dialogs */}
            {activeOrder && (
                <AddProductDialog 
                    container={activeOrder.id === -1 ? null : activeOrder}
                    allContainers={activeOrder.id === -1 ? orders : [activeOrder]}
                    operationId={activeOperation?.id || activeOrder?.operation_id}
                    open={isAddProductOpen}
                    onOpenChange={setIsAddProductOpen}
                    onSuccess={loadData}
                />
            )}

            {sparePartTargetProduct && (
                <AddSparePartDialog
                    container={activeOrder?.id === -1 ? null : activeOrder}
                    allContainers={orders}
                    productItem={sparePartTargetProduct}
                    open={isSparePartOpen}
                    onOpenChange={(v) => {
                        setIsSparePartOpen(v);
                        if (!v) setSparePartTargetProduct(null);
                    }}
                    onSuccess={loadData}
                />
            )}

            <AddLooseSparePartDialog
                container={activeOrder?.id === -1 ? null : activeOrder}
                allContainers={orders}
                open={isLooseSparePartOpen}
                onOpenChange={setIsLooseSparePartOpen}
                onSuccess={loadData}
            />

            {editProduct && (
                <EditProductDialog
                    item={editProduct}
                    container={activeOrder?.id === -1 ? null : activeOrder}
                    open={isEditProductOpen}
                    onOpenChange={setIsEditProductOpen}
                    onSuccess={loadData}
                />
            )}

            {detailProduct && (
                <ProductDetailModal
                    item={detailProduct}
                    exchangeRate={activeOperation?.exchange_rate || 5.0}
                    open={isDetailOpen}
                    onOpenChange={setIsDetailOpen}
                    onSuccess={loadData}
                />
            )}

            <EditDispatchDialog
                open={isDispatchDialogOpen}
                onOpenChange={setIsDispatchDialogOpen}
                operation={activeOperation}
                onSave={(updated) => {
                    setActiveOperation(updated);
                    loadData();
                }}
            />

            <EditDatesDialog
                open={isDatesDialogOpen}
                onOpenChange={setIsDatesDialogOpen}
                operation={activeOperation}
                onSave={(updated) => {
                    setActiveOperation(updated);
                    loadData();
                }}
            />

            {activeOperation && (
                <EditPaymentDialog
                    open={isPaymentDialogOpen}
                    onOpenChange={setIsPaymentDialogOpen}
                    operation={activeOperation}
                    definitiveCosts={definitiveCosts}
                    onUpdate={loadData}
                />
            )}

            <DocumentPreviewModal
                isOpen={isPreviewModalOpen}
                onClose={() => setIsPreviewModalOpen(false)}
                operation={activeOperation}
                containers={orders}
                docType={previewDocType}
                onUpdated={loadData}
            />
        </div>
    );
}
