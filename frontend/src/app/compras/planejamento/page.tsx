'use client';

import { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    getOperations,
    updateOperation,
    PurchaseOrder,
    PurchaseItem,
    ImportOperation,
} from '@/api/purchase';
import api from '@/services/api';
import { useUserContext } from '@/context/UserContext';
import {
    MoreHorizontal,
    Plus,
    Package,
    Loader2,
    ChevronDown,
    LayoutGrid,
    SlidersHorizontal,
    ReceiptText,
    Landmark,
    FileSpreadsheet,
    FileCode2,
    BarChart3,
    Ship,
    RefreshCw,
    Edit2,
    MessageSquare,
    Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { AddProductDialog } from '@/components/modules/purchases/AddProductDialog';
import { EditDispatchDialog } from '@/components/modules/purchases/EditDispatchDialog';
import { ProductDetailModal } from '@/components/modules/purchases/ProductDetailModal';
import { OperationDynamicPremissas } from '@/components/modules/purchases/OperationDynamicPremissas';
import { OperationPrecoDefinitivo } from '@/components/modules/purchases/OperationPrecoDefinitivo';
import { OperationFinanceiro } from '@/components/modules/purchases/OperationFinanceiro';
import { CreateOperationDialog } from '@/components/modules/purchases/CreateOperationDialog';
import { SyncSOPDialog } from '@/components/modules/purchases/SyncSOPDialog';
import { DocumentPreviewModal } from '@/components/modules/purchases/DocumentPreviewModal';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useAuroraViewportScale } from '@/features/operacoes/aurora/use-aurora-viewport-scale';
import styles from '@/features/compras/aurora/importacoes-aurora.module.css';
import { ImportPlanningOverview } from '@/features/compras/aurora/ImportPlanningOverview';
import {
    computeOperationSegments,
    getOperationItemsFlat,
    getOperationStatusBucket,
    getOperationStatusLabel,
    type ImportFleetStatus,
} from '@/features/compras/aurora/import-metrics';

type PlanningTabId = 'overview' | 'premissas' | 'preco_definitivo' | 'financeiro';

const PLANNING_TABS: ReadonlyArray<{
    id: PlanningTabId;
    label: string;
    icon: typeof LayoutGrid;
}> = [
    { id: 'overview', label: 'Visão geral', icon: LayoutGrid },
    { id: 'premissas', label: 'Premissas', icon: SlidersHorizontal },
    { id: 'preco_definitivo', label: 'Preço definitivo', icon: ReceiptText },
    { id: 'financeiro', label: 'Financeiro', icon: Landmark },
];

const STATUS_CONFIG: Record<string, { label: string }> = {
    planning: { label: 'Planejamento' },
    pending: { label: 'Pendente' },
    negociacao: { label: 'Negociação' },
    fabricacao: { label: 'Fabricação' },
    estufagem: { label: 'Estufagem' },
    embarcado: { label: 'Embarcado' },
    transporte: { label: 'Transporte' },
    aduana: { label: 'Aduana' },
    entregue: { label: 'Entregue' },
};

const STATUS_TONE_CLASS: Record<ImportFleetStatus, string> = {
    transit: styles.statusTransit,
    planned: styles.statusPlanned,
    past: styles.statusPast,
};

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function normalizePlanningTab(raw: string | null): PlanningTabId {
    const value = (raw || 'overview').toLowerCase();
    if (value === 'premissas') return 'premissas';
    if (value === 'preco_definitivo' || value === 'preco-definitivo') return 'preco_definitivo';
    if (value === 'financeiro') return 'financeiro';
    return 'overview';
}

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
    const { activeCompanySlug } = useUserContext();
    const queryClient = useQueryClient();
    const auroraScale = useAuroraViewportScale();
    const reducedMotion = useReducedMotion() ?? false;
    const tapMotion = reducedMotion ? undefined : { scale: 0.97 };

    const opParam = searchParams.get('op');
    const operationIdParam = searchParams.get('operationId');
    const orderId = searchParams.get('orderId');
    const requestedOperationId = opParam || operationIdParam;
    const currentTab = normalizePlanningTab(searchParams.get('tab'));
    const parsedRequestedOperationId = requestedOperationId ? parseInt(requestedOperationId, 10) : NaN;
    const parsedOrderId = orderId ? parseInt(orderId, 10) : NaN;
    const requestedOrderId = Number.isFinite(parsedOrderId) ? parsedOrderId : null;

    const {
        data: operationsData,
        isLoading: loading,
        refetch: refetchOperations,
    } = useQuery({
        queryKey: ['import-operations', activeCompanySlug],
        queryFn: () => getOperations(),
    });
    const operationsList = useMemo(() => operationsData ?? [], [operationsData]);

    const [operationDraft, setOperationDraft] = useState<ImportOperation | null>(null);
    const [savingPremissas, setSavingPremissas] = useState(false);
    const [savingDefinitive, setSavingDefinitive] = useState(false);
    const [savingFinanceiro, setSavingFinanceiro] = useState(false);
    const [isAddProductOpen, setIsAddProductOpen] = useState(false);
    const [isDispatchDialogOpen, setIsDispatchDialogOpen] = useState(false);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [detailProduct, setDetailProduct] = useState<PurchaseItem | null>(null);
    const [downloadingReport, setDownloadingReport] = useState<string | null>(null);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [previewDocType, setPreviewDocType] = useState<'proforma' | 'commercial-invoice' | 'packing-list' | 'mold'>('proforma');
    const [isCreateOperationOpen, setIsCreateOperationOpen] = useState(false);
    const [isSyncSopOpen, setIsSyncSopOpen] = useState(false);

    const handleTabChange = useCallback((newTab: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (newTab === 'overview') {
            params.delete('tab');
        } else {
            params.set('tab', newTab);
        }
        router.push(`/compras/planejamento?${params.toString()}`);
    }, [router, searchParams]);

    const setActiveTab = useCallback((tab: PlanningTabId) => {
        handleTabChange(tab);
    }, [handleTabChange]);

    const handleOperationSelect = useCallback((operationId: number) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('op', String(operationId));
        params.delete('operationId');
        params.delete('orderId');
        router.push(`/compras/planejamento?${params.toString()}`);
    }, [router, searchParams]);

    const downloadReport = async (reportKey: string, label: string) => {
        const idToUse = activeOperation?.id;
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
        if (!item) return 'Produto Sem Nome';
        const name = (item.product_name || '').replace(/[\s\u00a0]+/g, ' ').trim();
        if (name) return name;
        const desc = (item.description || '').replace(/[\s\u00a0]+/g, ' ').trim();
        if (desc) return desc;
        const code = (item.product_code || '').replace(/[\s\u00a0]+/g, ' ').trim();
        if (code) return code;
        return 'Produto Sem Nome';
    }, []);

    const aggregateItems = useCallback((items: PurchaseItem[]): PurchaseItem[] => {
        const grouped = new Map<string, PurchaseItem>();
        const seenIds = new Set<number>();

        items.forEach(item => {
            if (typeof item.id === 'number') {
                if (seenIds.has(item.id)) return;
                seenIds.add(item.id);
            }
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
            const applyMarginFallback = <T extends { margin_no_difal_percent?: number | null }>(variant: T): T => {
                if (
                    (variant.margin_no_difal_percent === undefined
                        || variant.margin_no_difal_percent === null
                        || variant.margin_no_difal_percent === 0)
                    && item.margin_no_difal_percent
                ) {
                    variant.margin_no_difal_percent = item.margin_no_difal_percent;
                }
                return variant;
            };

            if (!grouped.has(key)) {
                const clone: PurchaseItem = {
                    ...item,
                    product_name: displayName,
                    total_fob: itemFob,
                    total_cbm: itemCbm,
                    ...(item.variants
                        ? { variants: item.variants.map(v => applyMarginFallback({ ...v })) }
                        : {}),
                };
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
                            g.variants!.push(applyMarginFallback({ ...v }));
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

    const selectedOperation = useMemo<ImportOperation | null>(() => {
        if (operationsList.length === 0) return null;
        if (Number.isFinite(parsedRequestedOperationId)) {
            const found = operationsList.find(op => op.id === parsedRequestedOperationId);
            if (found) return found;
        }
        if (requestedOrderId !== null) {
            const owningOperation = operationsList.find(op =>
                op.id === requestedOrderId
                || (op.containers ?? []).some(container => container.id === requestedOrderId),
            );
            if (owningOperation) return owningOperation;
        }
        return operationsList[0];
    }, [operationsList, parsedRequestedOperationId, requestedOrderId]);

    const activeOperation = useMemo<ImportOperation | null>(() => {
        if (!selectedOperation) return null;
        if (operationDraft && operationDraft.id === selectedOperation.id) return operationDraft;
        return selectedOperation;
    }, [selectedOperation, operationDraft]);

    const setActiveOperation = useCallback((
        value: ImportOperation | ((prev: ImportOperation | null) => ImportOperation | null) | null,
    ) => {
        setOperationDraft(prev => {
            const base = prev && selectedOperation && prev.id === selectedOperation.id
                ? prev
                : selectedOperation;
            return typeof value === 'function' ? value(base) : value;
        });
    }, [selectedOperation]);

    const refreshOperations = useCallback(async () => {
        setOperationDraft(null);
        await refetchOperations();
    }, [refetchOperations]);

    useEffect(() => {
        setOperationDraft(null);
    }, [selectedOperation?.id]);

    const orders = useMemo<PurchaseOrder[]>(
        () => (activeOperation?.containers ?? []) as PurchaseOrder[],
        [activeOperation],
    );

    const activeOrder = useMemo<PurchaseOrder | null>(() => {
        if (!activeOperation) return null;
        const containers = activeOperation.containers ?? [];
        if (requestedOrderId !== null) {
            const matched = containers.find(container => container.id === requestedOrderId);
            if (matched) {
                return {
                    ...matched,
                    operation_id: matched.operation_id ?? activeOperation.id,
                } as PurchaseOrder;
            }
        }
        const rawItems = [...(activeOperation.items || []), ...containers.flatMap(c => c.items || [])];
        const allItems = aggregateItems(rawItems);
        const total_products_value = rawItems.reduce(
            (acc, item) => acc + (item.total_fob || ((item.quantity || 0) * (item.unit_fob || 0)) || 0),
            0,
        );
        return {
            id: -1,
            operation_id: activeOperation.id,
            name: activeOperation.name || 'Visão Geral',
            items: allItems,
            total_products_value,
        } as PurchaseOrder;
    }, [activeOperation, aggregateItems, requestedOrderId]);

    // Listen for save events from the operation tabs
    useEffect(() => {
        const handleSaveStatus = (event: Event) => {
            const detail = Boolean((event as CustomEvent<boolean>).detail);
            setSavingPremissas(detail);
            setSavingDefinitive(detail);
            setSavingFinanceiro(detail);
        };
        window.addEventListener('operation-saving-status', handleSaveStatus);
        return () => {
            window.removeEventListener('operation-saving-status', handleSaveStatus);
        };
    }, []);

    const applyUpdatedOperation = useCallback((updated: ImportOperation) => {
        setActiveOperation(prev => {
            if (!prev) return updated;
            return {
                ...prev,
                ...updated,
                containers: updated.containers ?? prev.containers,
                items: updated.items ?? prev.items,
            };
        });
        queryClient.setQueryData<ImportOperation[]>(['import-operations', activeCompanySlug], (current) => {
            if (!current) return current;
            return current.map(op => (
                op.id === updated.id
                    ? {
                        ...op,
                        ...updated,
                        containers: updated.containers ?? op.containers,
                        items: updated.items ?? op.items,
                    }
                    : op
            ));
        });
    }, [activeCompanySlug, queryClient, setActiveOperation]);

    const handleSaveOperation = useCallback(async (successMessage = 'Premissas salvas com sucesso!') => {
        if (!activeOperation || savingPremissas) return;
        setSavingPremissas(true);
        window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: true }));

        try {
            const updateData: Partial<ImportOperation> = { ...activeOperation };
            delete updateData.id;
            delete updateData.containers;
            delete updateData.created_at;
            delete updateData.updated_at;
            const updated = await updateOperation(activeOperation.id, updateData);
            applyUpdatedOperation(updated);
            toast.success(successMessage);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao salvar operação');
        } finally {
            setSavingPremissas(false);
            window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: false }));
        }
    }, [activeOperation, applyUpdatedOperation, savingPremissas]);

    const handleSavePremissas = useCallback(
        () => handleSaveOperation('Premissas salvas com sucesso!'),
        [handleSaveOperation],
    );

    const handleSaveDefinitiveCosts = useCallback(() => {
        if (savingDefinitive) return;
        window.dispatchEvent(new CustomEvent('operation-trigger-save'));
    }, [savingDefinitive]);

    const handleSaveFinanceiro = useCallback(
        () => handleSaveOperation('Financeiro salvo com sucesso!'),
        [handleSaveOperation],
    );

    const handleFinanceiroUpdate = useCallback((data: Partial<ImportOperation>) => {
        setActiveOperation(prev => (prev ? { ...prev, ...data } : prev));
    }, [setActiveOperation]);

    const handleOpenProductBySku = useCallback((sku: string) => {
        if (!activeOperation) return;
        const normalized = sku.trim().toLowerCase();
        const items = getOperationItemsFlat(activeOperation);
        const found = items.find(item => {
            const codes = [item.product_sku, item.product_code]
                .filter((value): value is string => Boolean(value))
                .map(value => String(value).trim().toLowerCase());
            if (codes.includes(normalized)) return true;
            if (`sku-${item.id}` === normalized) return true;
            return (item.product_name || '').trim().toLowerCase() === normalized;
        });
        if (found) {
            setDetailProduct(found);
            setIsDetailOpen(true);
        }
    }, [activeOperation]);

    const overviewData = useMemo(() => {
        if (!activeOperation) {
            return { segments: [], totalQty: 0, totalCbm: 0, totalBrl: 0, totalUsd: 0 };
        }
        const { segments, totalQty, totalCbm } = computeOperationSegments(activeOperation);
        const items = getOperationItemsFlat(activeOperation);
        const containers = activeOperation.containers ?? [];
        const containerTotal = containers.reduce(
            (sum, container) => sum + (Number(container.final_total_cost) || 0),
            0,
        );
        const itemsTotal = items.reduce(
            (sum, item) => sum + (Number(item.final_total_cost) || 0),
            0,
        );
        const totalBrl = containerTotal > 0 ? containerTotal : itemsTotal;
        const exchangeRate = Number(activeOperation.exchange_rate) || 0;
        const fobTotal = items.reduce((sum, item) => {
            const totalFob = Number(item.total_fob) || 0;
            const fallbackFob = (Number(item.unit_fob) || 0) * (Number(item.quantity) || 0);
            return sum + (totalFob > 0 ? totalFob : fallbackFob);
        }, 0);
        const totalUsd = exchangeRate > 0 && totalBrl > 0 ? totalBrl / exchangeRate : fobTotal;
        return { segments, totalQty, totalCbm, totalBrl, totalUsd };
    }, [activeOperation]);

    const operationSegments = overviewData;
    const activeTotalBrl = overviewData.totalBrl;
    const activeTotalUsd = overviewData.totalUsd;
    const containerLabel = activeOperation
        ? activeOperation.name?.trim() || `Contêiner #${activeOperation.id}`
        : '';

    const statusBucket: ImportFleetStatus = activeOperation
        ? getOperationStatusBucket(activeOperation)
        : 'planned';
    const statusLabel = getOperationStatusLabel(statusBucket);

    return (
        <div
            className={styles.page}
            data-aurora-full-bleed="true"
            data-size={auroraScale.size}
            style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
        >
            <header className={cn(styles.coast, styles.planningCoast)}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/planejamento-claro.svg)' }} />
                    <div style={{ backgroundImage: 'url(/aurora/paisagens/planejamento-escuro.svg)' }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <motion.div
                    className={styles.coastCopy}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.45, ease: EASE_OUT }}
                >
                    <div className={styles.coastTitle}>
                        <h1>Planejamento</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=importacoes"
                            className={styles.teamButton}
                            title="Conversar em #importacoes"
                        >
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            <span>importacoes</span>
                        </Link>
                    </div>

                    <div className={styles.coastTools}>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <motion.button
                                    type="button"
                                    whileTap={tapMotion}
                                    className={styles.coastButton}
                                    aria-label="Selecionar operação de importação"
                                >
                                    <Ship className="size-[15px]" aria-hidden="true" />
                                    <span>{activeOperation ? `Contêiner #${activeOperation.id}` : 'Contêiner'}</span>
                                    <ChevronDown className="size-3.5" aria-hidden="true" />
                                </motion.button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-64 text-xs">
                                {operationsList.length === 0 ? (
                                    <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
                                        Nenhuma operação encontrada
                                    </div>
                                ) : (
                                    operationsList.map((op) => {
                                        const opCfg = STATUS_CONFIG[op.status?.toLowerCase() || 'negociacao'] || STATUS_CONFIG.negociacao;
                                        return (
                                            <DropdownMenuItem
                                                key={op.id}
                                                onClick={() => handleOperationSelect(op.id)}
                                                className="flex cursor-pointer items-center justify-between gap-2"
                                            >
                                                <span className="min-w-0">
                                                    <span className="block truncate font-medium">
                                                        {op.name || `Operação #${op.id}`}
                                                    </span>
                                                    <span className="block text-[10px] text-muted-foreground">
                                                        Contêiner #{op.id} · {opCfg.label}
                                                    </span>
                                                </span>
                                                {op.id === activeOperation?.id && (
                                                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                                                )}
                                            </DropdownMenuItem>
                                        );
                                    })
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {activeOperation ? (
                            <Link
                                href={`/compras/embarques?op=${activeOperation.id}`}
                                className={styles.coastButton}
                            >
                                <Ship className="size-[15px]" aria-hidden="true" />
                                <span>Embarque</span>
                            </Link>
                        ) : (
                            <button type="button" className={styles.coastButton} disabled>
                                <Ship className="size-[15px]" aria-hidden="true" />
                                <span>Embarque</span>
                            </button>
                        )}

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <motion.button
                                    type="button"
                                    whileTap={tapMotion}
                                    className={styles.coastButton}
                                    aria-label="Ações administrativas da operação"
                                    title="Ações administrativas"
                                >
                                    <MoreHorizontal className="size-[15px]" aria-hidden="true" />
                                </motion.button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64 text-xs">
                                <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                                    Relatórios XLSX
                                </DropdownMenuLabel>
                                <DropdownMenuItem
                                    disabled={!activeOperation}
                                    onClick={() => {
                                        setPreviewDocType('proforma');
                                        setIsPreviewModalOpen(true);
                                    }}
                                    className="cursor-pointer"
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-blue-600 dark:text-blue-400" />
                                    <span>Proforma Invoice (PI)</span>
                                    <span className="ml-auto text-[10px] text-muted-foreground">Prévia</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => downloadReport('packing-list', 'Packing List (PL)')}
                                    disabled={!activeOperation || downloadingReport !== null}
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-emerald-600 dark:text-emerald-400" />
                                    <span>Packing List (PL)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => downloadReport('spare-parts', 'Detalhes de Peças (Spare Parts)')}
                                    disabled={!activeOperation || downloadingReport !== null}
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-emerald-600 dark:text-emerald-400" />
                                    <span>Detalhes de Peças (Spare Parts)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => downloadReport('commercial-invoice', 'Commercial Invoice (CI)')}
                                    disabled={!activeOperation || downloadingReport !== null}
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-amber-600 dark:text-amber-400" />
                                    <span>Commercial Invoice (CI)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    disabled={!activeOperation}
                                    onClick={() => {
                                        setPreviewDocType('mold');
                                        setIsPreviewModalOpen(true);
                                    }}
                                    className="cursor-pointer"
                                >
                                    <FileCode2 className="w-3.5 h-3.5 mr-2 text-indigo-600 dark:text-indigo-400" />
                                    <span>Proforma Mold (70%)</span>
                                    <span className="ml-auto text-[10px] text-muted-foreground">Prévia</span>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() => downloadReport('summary', 'Resumo da Operação')}
                                    disabled={!activeOperation || downloadingReport !== null}
                                    className="cursor-pointer"
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-indigo-600 dark:text-indigo-400" />
                                    <span>Resumo da Operação</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => downloadReport('unit-cost', 'Custo Unitário')}
                                    disabled={!activeOperation || downloadingReport !== null}
                                    className="cursor-pointer"
                                >
                                    <BarChart3 className="w-3.5 h-3.5 mr-2 text-rose-600 dark:text-rose-400" />
                                    <span>Custo Unitário por SKU</span>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    disabled={!activeOperation}
                                    onClick={() => setIsDispatchDialogOpen(true)}
                                    className="cursor-pointer"
                                >
                                    <Edit2 className="w-3.5 h-3.5 mr-2 text-zinc-500 dark:text-zinc-400" />
                                    <span>Editar despacho</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    disabled={!activeOperation || activeOperation.calculation_mode === 'preco_definitivo'}
                                    onClick={() => setIsAddProductOpen(true)}
                                    className="cursor-pointer"
                                    title={
                                        activeOperation?.calculation_mode === 'preco_definitivo'
                                            ? 'Carga consolidada no modo Preço Definitivo. Alterne para o modo Premissas para adicionar novos produtos.'
                                            : undefined
                                    }
                                >
                                    <Plus className="w-3.5 h-3.5 mr-2 text-emerald-600 dark:text-emerald-400" />
                                    <span>Adicionar produto</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => setIsCreateOperationOpen(true)}
                                    className="cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5 mr-2 text-zinc-500 dark:text-zinc-400" />
                                    <span>Nova operação</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => setIsSyncSopOpen(true)}
                                    className="cursor-pointer"
                                >
                                    <RefreshCw className="w-3.5 h-3.5 mr-2 text-zinc-500 dark:text-zinc-400" />
                                    <span>Sincronizar S&OP</span>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </motion.div>
            </header>

            <div className={styles.impBody}>
                <div className={styles.inlineTabs}>
                    <div
                        className={styles.inlineTabsGroup}
                        role="tablist"
                        aria-label="Seções do planejamento"
                    >
                        {PLANNING_TABS.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = currentTab === tab.id;
                            return (
                                <motion.button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    id={`planning-tab-${tab.id}`}
                                    aria-selected={isActive}
                                    aria-controls={`planning-panel-${tab.id}`}
                                    whileTap={tapMotion}
                                    className={cn(styles.inlineTab, isActive && styles.inlineTabActive)}
                                    onClick={() => handleTabChange(tab.id)}
                                >
                                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                                    <span>{tab.label}</span>
                                </motion.button>
                            );
                        })}
                    </div>

                    {activeOperation ? (
                        <motion.span
                            key={`${activeOperation.id}-${statusLabel}`}
                            className={cn(styles.statusPill, STATUS_TONE_CLASS[statusBucket])}
                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: reducedMotion ? 0 : 0.28, ease: EASE_OUT }}
                        >
                            {statusLabel}
                        </motion.span>
                    ) : null}
                </div>

                {loading && !activeOperation ? (
                    <motion.div
                        className="flex min-h-[320px] items-center justify-center"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: reducedMotion ? 0 : 0.3, ease: EASE_OUT }}
                    >
                        <div className="text-center space-y-3 text-muted-foreground">
                            <Spinner size="lg" className="mx-auto" />
                            <p className="text-xs font-medium">Carregando planejamento da operação...</p>
                        </div>
                    </motion.div>
                ) : !activeOperation ? (
                    <motion.div
                        className="min-w-0"
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.42, ease: EASE_OUT }}
                    >
                        <EmptyState
                            icon={<Package className="size-6" />}
                            title="Nenhuma operação de importação encontrada"
                            description="Crie uma nova operação para começar o planejamento de compras e embarques."
                            action={
                                <Button type="button" size="sm" onClick={() => setIsCreateOperationOpen(true)} className="gap-1.5">
                                    <Plus className="size-3.5" />
                                    Nova operação
                                </Button>
                            }
                        />
                    </motion.div>
                ) : (
                    <AnimatePresence mode="wait" initial={false}>
                        {currentTab === 'overview' && (
                            <motion.div
                                key="overview"
                                role="tabpanel"
                                id="planning-panel-overview"
                                aria-labelledby="planning-tab-overview"
                                className="min-w-0"
                                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={
                                    reducedMotion
                                        ? { opacity: 0, transition: { duration: 0 } }
                                        : {
                                              opacity: 0,
                                              y: -6,
                                              transition: { duration: 0.14, ease: EASE_OUT },
                                          }
                                }
                                transition={{ duration: reducedMotion ? 0 : 0.36, ease: EASE_OUT }}
                            >
                                <ImportPlanningOverview
                                    operation={activeOperation}
                                    segments={overviewData.segments}
                                    totalQty={overviewData.totalQty}
                                    totalCbm={overviewData.totalCbm}
                                    totalBrl={overviewData.totalBrl}
                                    totalUsd={overviewData.totalUsd}
                                    onOpenPremissas={() => handleTabChange('premissas')}
                                    onOpenPrecoDefinitivo={() => handleTabChange('preco_definitivo')}
                                    onOpenFinanceiro={() => handleTabChange('financeiro')}
                                    onOpenFactory={() => router.push('/compras/fabricas')}
                                    onOpenProduct={handleOpenProductBySku}
                                    onOpenVolumeView={() => router.push(`/compras/embarques?op=${activeOperation.id}`)}
                                    onViewVoyage={() => router.push(`/compras/embarques?op=${activeOperation.id}&vista=detalhe`)}
                                />
                            </motion.div>
                        )}

                        {currentTab === 'premissas' && (
                            <motion.div
                                key="premissas"
                                role="tabpanel"
                                id="planning-panel-premissas"
                                aria-labelledby="planning-tab-premissas"
                                className="min-w-0 pt-5"
                                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={
                                    reducedMotion
                                        ? { opacity: 0, transition: { duration: 0 } }
                                        : {
                                              opacity: 0,
                                              y: -6,
                                              transition: { duration: 0.14, ease: EASE_OUT },
                                          }
                                }
                                transition={{ duration: reducedMotion ? 0 : 0.36, ease: EASE_OUT }}
                            >
                                <OperationDynamicPremissas
                                    key={activeOperation.id}
                                    operation={activeOperation}
                                    onChange={(updated) => setActiveOperation(updated)}
                                    containerLabel={containerLabel}
                                    segments={operationSegments.segments}
                                    totalUnits={operationSegments.totalQty}
                                    totalCbm={operationSegments.totalCbm}
                                    baseUsd={activeTotalUsd}
                                    onSavePremissas={handleSavePremissas}
                                    savingPremissas={savingPremissas}
                                    onOpenClosing={() => setActiveTab('preco_definitivo')}
                                    onOpenTaxes={() => router.push('/compras/catalogo?tab=tributos')}
                                />
                            </motion.div>
                        )}

                        {currentTab === 'preco_definitivo' && (
                            <motion.div
                                key="preco_definitivo"
                                role="tabpanel"
                                id="planning-panel-preco_definitivo"
                                aria-labelledby="planning-tab-preco_definitivo"
                                className="min-w-0 pt-5"
                                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={
                                    reducedMotion
                                        ? { opacity: 0, transition: { duration: 0 } }
                                        : {
                                              opacity: 0,
                                              y: -6,
                                              transition: { duration: 0.14, ease: EASE_OUT },
                                          }
                                }
                                transition={{ duration: reducedMotion ? 0 : 0.36, ease: EASE_OUT }}
                            >
                                <OperationPrecoDefinitivo
                                    key={activeOperation.id}
                                    operationId={activeOperation.id}
                                    operation={activeOperation}
                                    containerLabel={containerLabel}
                                    forecastBrl={activeTotalBrl}
                                    totalUnits={operationSegments.totalQty}
                                    totalCbm={operationSegments.totalCbm}
                                    onSaveDefinitive={handleSaveDefinitiveCosts}
                                    savingDefinitive={savingDefinitive}
                                    onOpenPremissas={() => setActiveTab('premissas')}
                                    onOpenFinanceiro={() => setActiveTab('financeiro')}
                                />
                            </motion.div>
                        )}

                        {currentTab === 'financeiro' && (
                            <motion.div
                                key="financeiro"
                                role="tabpanel"
                                id="planning-panel-financeiro"
                                aria-labelledby="planning-tab-financeiro"
                                className="min-w-0 pt-5"
                                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={
                                    reducedMotion
                                        ? { opacity: 0, transition: { duration: 0 } }
                                        : {
                                              opacity: 0,
                                              y: -6,
                                              transition: { duration: 0.14, ease: EASE_OUT },
                                          }
                                }
                                transition={{ duration: reducedMotion ? 0 : 0.36, ease: EASE_OUT }}
                            >
                                <OperationFinanceiro
                                    key={activeOperation.id}
                                    operation={activeOperation}
                                    onUpdate={handleFinanceiroUpdate}
                                    onSaveFinanceiro={handleSaveFinanceiro}
                                    savingFinanceiro={savingFinanceiro}
                                    onOpenVoyage={() => router.push(`/compras/embarques?op=${activeOperation.id}&vista=detalhe`)}
                                    onOpenClosing={() => setActiveTab('preco_definitivo')}
                                />
                            </motion.div>
                        )}
                    </AnimatePresence>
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
                    onSuccess={refreshOperations}
                />
            )}

            {detailProduct && (
                <ProductDetailModal
                    item={detailProduct}
                    exchangeRate={activeOperation?.exchange_rate || 5.0}
                    open={isDetailOpen}
                    onOpenChange={setIsDetailOpen}
                    onSuccess={refreshOperations}
                />
            )}

            <EditDispatchDialog
                open={isDispatchDialogOpen}
                onOpenChange={setIsDispatchDialogOpen}
                operation={activeOperation}
                onSave={(updated) => {
                    applyUpdatedOperation(updated);
                    void refreshOperations();
                }}
            />

            <DocumentPreviewModal
                isOpen={isPreviewModalOpen}
                onClose={() => setIsPreviewModalOpen(false)}
                operation={activeOperation}
                containers={orders}
                docType={previewDocType}
                onUpdated={refreshOperations}
            />

            <CreateOperationDialog
                open={isCreateOperationOpen}
                onOpenChange={setIsCreateOperationOpen}
            />

            <SyncSOPDialog
                open={isSyncSopOpen}
                onOpenChange={setIsSyncSopOpen}
                operations={operationsList.length > 0 ? operationsList : activeOperation ? [activeOperation] : []}
            />
        </div>
    );
}
