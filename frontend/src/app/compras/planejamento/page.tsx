'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { getOrders, getOperation, updateOperation, PurchaseOrder, PurchaseItem, PurchaseItemVariant, ImportOperation, deleteItem, deleteOperationItem, getDefinitiveCosts, DefinitiveCost } from '@/api/purchase';
import api from '@/services/api';
import { 
    CheckCircle2, 
    MoreHorizontal, 
    Plus, 
    Check, 
    Bike, 
    Package, 
    Truck,
    Loader2,
    ChevronLeft,
    ChevronRight,
    FileText,
    Edit2,
    Trash2
} from 'lucide-react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { AddProductDialog } from '@/components/modules/purchases/AddProductDialog';
import { EditDispatchDialog } from '@/components/modules/purchases/EditDispatchDialog';
import { EditPaymentDialog } from '@/components/modules/purchases/EditPaymentDialog';
import { EditProductDialog } from '@/components/modules/purchases/EditProductDialog';
import { ProductDetailModal } from '@/components/modules/purchases/ProductDetailModal';
import OperationDetail from '@/components/modules/purchases/OperationDetail';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';

export default function PlanningPage() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center min-h-[400px]">
                    <div className="flex flex-col items-center gap-3">
                        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                        <span className="text-sm font-semibold text-slate-600 drop-shadow-md">Carregando...</span>
                    </div>
                </div>
            }
        >
            <PlanningRouter />
        </Suspense>
    );
}

function PlanningRouter() {
    const searchParams = useSearchParams();
    const tab = searchParams.get('tab') || 'overview';
    const operationId = searchParams.get('operationId');

    if (operationId && ['arquivos', 'notas', 'financeiro'].includes(tab)) {
        return <OperationDetail operationId={Number(operationId)} initialTab={tab} />;
    }

    return <PlanningContent />;
}

function PlanningContent() {
    const searchParams = useSearchParams();
    const operationId = searchParams.get('operationId');
    const orderId = searchParams.get('orderId');

    const [orders, setOrders] = useState<PurchaseOrder[]>([]);
    const [activeOrder, setActiveOrder] = useState<PurchaseOrder | null>(null);
    const [activeOperation, setActiveOperation] = useState<ImportOperation | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAddProductOpen, setIsAddProductOpen] = useState(false);
    const [isDispatchDialogOpen, setIsDispatchDialogOpen] = useState(false);
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
    const [definitiveCosts, setDefinitiveCosts] = useState<DefinitiveCost | null>(null);

    const [isEditProductOpen, setIsEditProductOpen] = useState(false);
    const [editProduct, setEditProduct] = useState<PurchaseItem | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [detailProduct, setDetailProduct] = useState<PurchaseItem | null>(null);
    const [downloadingReport, setDownloadingReport] = useState<string | null>(null);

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
    const [isPremissasOpen, setIsPremissasOpen] = useState(false);
    const [isPrecoDefinitivoOpen, setIsPrecoDefinitivoOpen] = useState(false);

    function getItemDisplayName(item?: Partial<PurchaseItem> | null): string {
        if (!item) return "Produto Sem Nome";
        const name = (item.product_name || "").replace(/[\s\u00a0]+/g, ' ').trim();
        if (name) return name;
        const desc = (item.description || "").replace(/[\s\u00a0]+/g, ' ').trim();
        if (desc) return desc;
        const code = (item.product_code || "").replace(/[\s\u00a0]+/g, ' ').trim();
        if (code) return code;
        return "Produto Sem Nome";
    }

    function aggregateItems(items: PurchaseItem[]): PurchaseItem[] {
        const grouped = new Map<string, PurchaseItem>();
        
        items.forEach(item => {
            const displayName = getItemDisplayName(item);
            const key = displayName;
            if (!grouped.has(key)) {
                const clone = JSON.parse(JSON.stringify(item));
                clone.product_name = displayName;
                grouped.set(key, clone);
            } else {
                const g = grouped.get(key)!;
                g.quantity = (g.quantity || 0) + (item.quantity || 0);
                g.total_cbm = (g.total_cbm || 0) + (item.total_cbm || 0);
                g.total_fob = (g.total_fob || 0) + (item.total_fob || 0);
                g.total_import_cost = (g.total_import_cost || 0) + (item.total_import_cost || 0);
                g.final_total_cost = (g.final_total_cost || 0) + (item.final_total_cost || 0);
                
                if (item.variants && item.variants.length > 0) {
                    if (!g.variants) g.variants = [];
                    item.variants.forEach(v => {
                        const existV = g.variants!.find(gv => gv.voltage === v.voltage);
                        if (existV) {
                            existV.quantity = (existV.quantity || 0) + (v.quantity || 0);
                        } else {
                            g.variants!.push(JSON.parse(JSON.stringify(v)));
                        }
                    });
                }
            }
        });
        
        const result = Array.from(grouped.values());
        result.forEach(g => {
            if (g.quantity && g.quantity > 0) {
                g.unit_fob = g.total_fob / g.quantity;
            }
        });
        return result;
    }

    const loadData = async () => {
        setLoading(true);
        try {
            if (orderId) {
                const data = await getOrders();
                setOrders(data);
                const found = data.find(o => o.id === parseInt(orderId));
                setActiveOrder(found || data[data.length - 1]);
            } else if (operationId) {
                const op = await getOperation(parseInt(operationId));
                setActiveOperation(op);
                setOrders(op.containers || []);
                const containers = op.containers || [];
                const opItems = op.items || [];
                const rawItems = [...opItems, ...containers.flatMap(c => c.items || [])];
                const allItems = aggregateItems(rawItems);
                
                const total_products_value = rawItems.reduce((acc, i) => acc + (i.total_fob || ((i.quantity || 0) * (i.unit_fob || 0)) || 0), 0);

                setActiveOrder({
                    id: -1,
                    operation_id: op.id,
                    name: op.name || 'Visão Geral',
                    items: allItems,
                    total_products_value
                } as PurchaseOrder);

                try {
                    const costs = await getDefinitiveCosts(op.id);
                    setDefinitiveCosts(costs);
                } catch (e) {
                    console.error("Failed to fetch definitive costs", e);
                }
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [orderId, operationId]);

    async function handleCalculationModeChange(mode: string) {
        if (!activeOperation) return;
        try {
            await updateOperation(activeOperation.id, { calculation_mode: mode });
            await loadData();
            toast.success('Base de cálculo atualizada!');
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar base de cálculo');
        }
    }

    async function handleDeleteProduct(productName: string) {
        if (!activeOperation && !orderId) return;
        if (!confirm(`Deseja realmente excluir o produto "${productName}"?`)) return;

        setLoading(true);
        try {
            if (operationId && activeOperation) {
                const operationItems = activeOperation.items?.filter(item => getItemDisplayName(item) === productName) || [];
                const containerItems: { orderId: number, itemId: number }[] = [];
                (activeOperation.containers || []).forEach(container => {
                    (container.items || []).forEach(item => {
                        if (getItemDisplayName(item) === productName) {
                            containerItems.push({ orderId: container.id, itemId: item.id! });
                        }
                    });
                });

                const deletePromises: Promise<void>[] = [];
                for (const item of operationItems) {
                    if (item.id) deletePromises.push(deleteOperationItem(activeOperation.id, item.id));
                }
                for (const ci of containerItems) {
                    deletePromises.push(deleteItem(ci.orderId, ci.itemId));
                }
                await Promise.all(deletePromises);
            } else if (orderId && activeOrder) {
                const item = activeOrder.items?.find(i => getItemDisplayName(i) === productName);
                if (item?.id) {
                    await deleteItem(activeOrder.id, item.id);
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
            <div className="flex-1 flex items-center justify-center h-full min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                    <span className="text-sm font-semibold text-slate-600 drop-shadow-md">Carregando dados da operação...</span>
                </div>
            </div>
        );
    }

    const suppliers = activeOrder?.items 
        ? Array.from(new Set(activeOrder.items.map(item => item.supplier).filter(Boolean)))
        : [];
    const suppliersText = suppliers.length > 0 ? suppliers.join(', ') : 'N/A';

    return (
        <div className="flex-1 flex flex-col h-full text-sm text-slate-600">
            <div className="w-full p-4 md:p-6">
                
                {/* Main Content Layout */}
                <div className="space-y-6">

                    {/* Order Header Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-slate-200 pb-6">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                            Order ID: <span className="text-orange-500">#{activeOrder?.name || 'N/A'}</span>
                        </h2>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-sm font-medium text-slate-700">
                            <CheckCircle2 className="w-4 h-4 text-slate-400" />
                            Pagamento Finalizados
                        </span>
                        <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-sm font-medium">
                            Operação Finalizada
                        </span>
                        <div className="w-full mt-1 text-sm text-slate-400">
                            28 de Abril de 2026, 13h30m
                        </div>
                    </div>

                    {/* Base de Cálculo Toggle */}
                    {activeOperation && (
                        <div className="flex items-center mt-4 sm:mt-0">
                            <div className="flex items-center p-0.5 bg-slate-100/80 border border-slate-200/60 rounded-lg">
                                <button
                                    onClick={() => handleCalculationModeChange('premissas')}
                                    className={`px-4 py-1.5 text-[11px] font-bold rounded-md transition-all tracking-wide ${
                                        activeOperation.calculation_mode === 'premissas' || !activeOperation.calculation_mode
                                            ? 'bg-white text-slate-800 shadow-sm border border-slate-200/50'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                >
                                    Premissas
                                </button>
                                <button
                                    onClick={() => handleCalculationModeChange('preco_definitivo')}
                                    className={`px-4 py-1.5 text-[11px] font-bold rounded-md transition-all tracking-wide ${
                                        activeOperation.calculation_mode === 'preco_definitivo'
                                            ? 'bg-white text-slate-800 shadow-sm border border-slate-200/50'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                >
                                    Preço Definitivo
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Info Cards Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    
                    {/* Customer Info */}
                    <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-semibold text-slate-900">Informações de Importação</h3>
                            <button className="text-slate-400 hover:text-slate-600">
                                <MoreHorizontal className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="space-y-3 text-sm">
                            <div className="grid grid-cols-[80px_1fr] gap-2">
                                <span className="text-slate-400">Fábricas</span>
                                <span className="text-slate-900 font-medium">{suppliersText}</span>
                            </div>
                                <div className="grid grid-cols-[80px_1fr] gap-2">
                                    <span className="text-slate-400">Invoices</span>
                                    <span className="text-slate-900 font-medium">R260424, R212345</span>
                                </div>
                                <div className="grid grid-cols-[80px_1fr] gap-2">
                                    <span className="text-slate-400">Molds</span>
                                    <span className="text-slate-900 font-medium">AO240925, BR235621</span>
                                </div>
                            </div>
                            <div className="flex gap-2 mt-5">
                                <Button variant="outline" size="sm" className="flex-1" onClick={() => downloadReport('proforma', 'PI')} disabled={downloadingReport !== null}>{downloadingReport === 'proforma' ? "..." : "PI"}</Button>
                                <Button variant="outline" size="sm" className="flex-1" onClick={() => downloadReport('packing-list', 'PL')} disabled={downloadingReport !== null}>{downloadingReport === 'packing-list' ? "..." : "PL"}</Button>
                                <Button variant="outline" size="sm" className="flex-1" onClick={() => downloadReport('commercial-invoice', 'CL')} disabled={downloadingReport !== null}>{downloadingReport === 'commercial-invoice' ? "..." : "CL"}</Button>
                                <Button variant="outline" size="sm" className="flex-1" onClick={() => downloadReport('mold', 'Mold')} disabled={downloadingReport !== null}>{downloadingReport === 'mold' ? "..." : "Mold"}</Button>
                            </div>
                        </div>

                        {/* Payment Details */}
                        <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="font-semibold text-slate-900">Detalhes de Pagamento</h3>
                                <button 
                                    className="text-slate-400 hover:text-slate-600"
                                    onClick={() => setIsPaymentDialogOpen(true)}
                                >
                                    <MoreHorizontal className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="space-y-3 text-sm">
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                    <span className="text-slate-400">Primeiro Pag.</span>
                                    <span className="text-slate-900 font-medium">
                                        {activeOperation?.date_primeiro_pagamento 
                                            ? new Date(activeOperation.date_primeiro_pagamento).toLocaleDateString('pt-BR') 
                                            : '-'}
                                    </span>
                                </div>
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                    <span className="text-slate-400">Valor de Pag.</span>
                                    <span className="text-slate-900 font-medium">
                                        US$ {((definitiveCosts?.produtos_pi || 0) * (activeOperation?.financeiro_pct_primeiro ?? 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                    <span className="text-slate-400">Segundo Pag.</span>
                                    <span className="text-slate-900 font-medium">
                                        {activeOperation?.date_segundo_pagamento 
                                            ? new Date(activeOperation.date_segundo_pagamento).toLocaleDateString('pt-BR') 
                                            : '-'}
                                    </span>
                                </div>
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                    <span className="text-slate-400">Valor de Pag.</span>
                                    <span className="text-slate-900 font-medium">
                                        US$ {(((definitiveCosts?.produtos_pi || 0) * (activeOperation?.financeiro_pct_segundo ?? 0) / 100) + (definitiveCosts?.produtos_mold || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                                <div className="grid grid-cols-[100px_1fr] gap-2">
                                    <span className="text-slate-400">Nacionalização</span>
                                    <span className="text-slate-900 font-medium">
                                        {activeOperation?.date_nacionalizacao 
                                            ? new Date(activeOperation.date_nacionalizacao).toLocaleDateString('pt-BR') 
                                            : '-'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Delivery Info */}
                        <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="font-semibold text-slate-900">Despacho</h3>
                                <button 
                                    className="text-slate-400 hover:text-slate-600"
                                    onClick={() => setIsDispatchDialogOpen(true)}
                                >
                                    <MoreHorizontal className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="space-y-3 text-sm">
                                <div className="grid grid-cols-[90px_1fr] gap-2">
                                    <span className="text-slate-400">Empresa</span>
                                    <span className="text-slate-900 font-medium">{activeOperation?.dispatch_company || '-'}</span>
                                </div>
                                <div className="grid grid-cols-[90px_1fr] gap-2">
                                    <span className="text-slate-400">Acessor</span>
                                    <span className="text-slate-900 font-medium">{activeOperation?.dispatch_assessor || '-'}</span>
                                </div>
                                <div className="grid grid-cols-[90px_1fr] gap-2">
                                    <span className="text-slate-400">Porto</span>
                                    <span className="text-slate-900 font-medium">{activeOperation?.dispatch_port || '-'}</span>
                                </div>
                                <div className="grid grid-cols-[90px_1fr] gap-2">
                                    <span className="text-slate-400">Destino Final</span>
                                    <span className="text-slate-900 font-medium">{activeOperation?.dispatch_destination || '-'}</span>
                                </div>
                            </div>
                        </div>

                    </div>

                    {/* Main Content Area: Order Items & Shipping */}
                    <div className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-6">
                        
                        {/* Order Items Column */}
                        <div className="space-y-6">
                            
                            {/* Order Items List */}
                            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5">
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-semibold text-slate-900">Produtos</h3>
                                </div>
                                <div className="space-y-4">
                                    {(!activeOrder?.items || activeOrder.items.length === 0) ? (
                                        <div className="text-center py-6 text-slate-400 text-sm border-2 border-dashed border-slate-100 rounded-xl">
                                            Nenhum produto neste pedido.
                                        </div>
                                    ) : (
                                        activeOrder.items.map((item, idx) => {
                                            const v127 = item.variants?.find(v => v.voltage === '127V' || v.voltage === '127v');
                                            const v220 = item.variants?.find(v => v.voltage === '220V' || v.voltage === '220v');
                                            
                                            return (
                                                <div key={idx}>
                                                    <div className="flex items-center gap-4 group hover:bg-slate-50 p-2 -mx-2 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-slate-100">
                                                        <div className="w-16 h-12 bg-slate-100 rounded-lg border border-slate-200 overflow-hidden relative shrink-0">
                                                            {item.photo_url ? (
                                                                <Image 
                                                                    src={item.photo_url} 
                                                                    alt={item.product_name || "Product"} 
                                                                    fill 
                                                                    className="object-cover"
                                                                />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                                    <Package className="w-6 h-6" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="text-xs text-slate-400 mb-0.5 truncate">{item.supplier || 'N/A'}</div>
                                                            <div className="font-semibold text-slate-900 text-sm truncate">{item.product_name}</div>
                                                            {item.variants && item.variants.length > 0 ? (
                                                                <div className="text-[11px] text-slate-500 mt-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                                                                    <span className="font-medium text-slate-400">MC % sem Difal:</span>
                                                                    {[...item.variants].sort((a, b) => (a.voltage || '').localeCompare(b.voltage || '')).map((v, i) => (
                                                                        <React.Fragment key={i}>
                                                                            {i > 0 && <span className="text-slate-300">|</span>}
                                                                            <span>{v.voltage}: <strong className="text-slate-700">{((v.margin_no_difal_percent || 0) * 100).toFixed(1)}%</strong></span>
                                                                        </React.Fragment>
                                                                    ))}
                                                                </div>
                                                            ) : item.mc_cbm_sem_difal_percent !== undefined ? (
                                                                <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                                                                    <span className="font-medium text-slate-400">MC % sem Difal:</span>
                                                                    <strong className="text-slate-700">{((item.mc_cbm_sem_difal_percent || 0) * 100).toFixed(1)}%</strong>
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                        <div className="text-right shrink-0">
                                                            <div className="text-xs text-slate-400 mb-0.5">Preço</div>
                                                            <div className="font-bold text-slate-900">${(item.unit_fob || 0).toFixed(2)}</div>
                                                        </div>
                                                        <div className="text-right ml-4 shrink-0">
                                                            <div className="text-xs text-slate-400 mb-0.5">Qtd</div>
                                                            <div className="font-bold text-slate-900">{item.quantity}</div>
                                                        </div>
                                                        <div className="text-right ml-4 shrink-0">
                                                            <div className="text-xs text-slate-400 mb-0.5">Volume</div>
                                                            <div className="font-bold text-slate-900">{(item.total_cbm || 0).toFixed(2)}</div>
                                                        </div>
                                                        <div className="ml-4 shrink-0 flex items-center">
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button variant="ghost" size="icon" className="h-8 w-8">
                                                                        <MoreHorizontal className="h-4 w-4" />
                                                                    </Button>
                                                                </DropdownMenuTrigger>
                                                                <DropdownMenuContent align="end">
                                                                    <DropdownMenuItem onClick={() => { setDetailProduct(item); setIsDetailOpen(true); }}>
                                                                        <FileText className="w-4 h-4 mr-2" />
                                                                        Detalhamento
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem onClick={() => { setEditProduct(item); setIsEditProductOpen(true); }}>
                                                                        <Edit2 className="w-4 h-4 mr-2" />
                                                                        Editar
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem onClick={() => handleDeleteProduct(item.product_name || '')}>
                                                                        <Trash2 className="w-4 h-4 mr-2" />
                                                                        Excluir
                                                                    </DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                        </div>
                                                    </div>
                                                    {idx < (activeOrder.items?.length || 0) - 1 && (
                                                        <div className="my-2">
                                                            <Separator />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}

                                    {/* Add Product Button */}
                                    <button 
                                        onClick={() => setIsAddProductOpen(true)}
                                        className="w-full py-4 mt-2 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 font-semibold hover:bg-slate-50 hover:text-slate-600 hover:border-slate-300 transition flex justify-center items-center gap-2"
                                    >
                                        <Plus className="w-5 h-5" />
                                        ADICIONAR PRODUTO
                                    </button>
                                </div>
                            </div>

            {activeOrder && (
                <AddProductDialog 
                    container={activeOrder.id === -1 ? null : activeOrder}
                    allContainers={activeOrder.id === -1 ? orders : [activeOrder]}
                    operationId={activeOperation?.id}
                    open={isAddProductOpen}
                    onOpenChange={setIsAddProductOpen}
                    onSuccess={loadData}
                />
            )}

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

                            {/* Order Summary */}
                            <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5">
                                <h3 className="font-semibold text-slate-900 mb-4">Resumo da Compra</h3>
                                <div className="space-y-3 text-sm">
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-500">Quantidade Total</span>
                                        <span className="font-semibold text-slate-900">{(activeOrder?.items || []).length} Itens</span>
                                        <span className="font-bold text-slate-900 text-lg">{(activeOrder?.items || []).reduce((acc, item) => acc + (item.quantity || 0), 0)}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-500">Volume Total</span>
                                        <span className="text-slate-400 text-xs">{(activeOrder?.items || []).reduce((acc, item) => acc + (item.total_cbm || 0), 0).toFixed(2)} m³ / 64.00 m³</span>
                                        <span className="font-semibold text-slate-900">{(activeOrder?.items || []).reduce((acc, item) => acc + (item.total_cbm || 0), 0).toFixed(2)} m³</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-500">Margem Média</span>
                                        <span className="font-semibold text-slate-900">27%</span>
                                    </div>
                                    
                                    <div className="py-2">
                                        <Separator />
                                    </div>
                                    
                                    <div className="flex justify-between items-center">
                                        <span className="font-medium text-slate-900">Preço Final (FOB)</span>
                                        <span className="font-bold text-slate-900 text-lg">${(activeOrder?.total_products_value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Shipping Info Column */}
                        <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 flex flex-col">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="font-semibold text-slate-900">Informações de Envio</h3>
                                <button className="text-slate-400 hover:text-slate-600">
                                    <MoreHorizontal className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="flex justify-between items-end mb-8 border-b border-slate-200 pb-4">
                                <div>
                                    <div className="text-slate-400 text-xs mb-1">Rastreio</div>
                                    <div className="font-bold text-orange-500 text-lg">SHP-56789</div>
                                </div>
                                <div className="text-right">
                                    <div className="text-slate-400 text-xs mb-1">Status</div>
                                    <span className="inline-block px-2 py-1 rounded bg-purple-100 text-purple-700 text-xs font-medium">
                                        Normal
                                    </span>
                                </div>
                            </div>
                            
                            {/* Timeline */}
                            <div className="relative flex-1">
                                {/* Connecting Line */}
                                <div className="absolute left-[88px] top-4 bottom-4 w-0.5 bg-orange-500/30 rounded"></div>
                                <div className="space-y-6">
                                    
                                    {/* Step 1 */}
                                    <div className="flex relative">
                                        <div className="w-20 text-right pr-4 pt-1">
                                            <div className="text-xs text-slate-500 font-medium">July 29, 2025</div>
                                            <div className="text-[10px] text-slate-400">01:15 PM</div>
                                        </div>
                                        <div className="relative z-10 flex items-center justify-center w-6 h-6 rounded-full bg-white border-2 border-orange-500 text-orange-500 shrink-0 mt-0.5">
                                            <Check className="w-3 h-3" />
                                        </div>
                                        <div className="pl-4 pb-2">
                                            <div className="font-semibold text-slate-900 text-sm">Fabricação</div>
                                            <div className="text-xs text-slate-400 mt-0.5">Package delivered to recipient</div>
                                        </div>
                                    </div>
                                    
                                    {/* Step 2 */}
                                    <div className="flex relative">
                                        <div className="w-20 text-right pr-4 pt-1">
                                            <div className="text-xs text-slate-500 font-medium">July 29, 2025</div>
                                            <div className="text-[10px] text-slate-400">09:30 AM</div>
                                        </div>
                                        <div className="relative z-10 flex items-center justify-center w-6 h-6 rounded-full bg-white border-2 border-orange-500 text-orange-500 shrink-0 mt-0.5">
                                            <Bike className="w-3 h-3" />
                                        </div>
                                        <div className="pl-4 pb-2">
                                            <div className="font-semibold text-slate-900 text-sm">Em Transito</div>
                                            <div className="text-xs text-slate-400 mt-0.5">Out for delivery to the recipient</div>
                                        </div>
                                    </div>
                                    
                                    {/* Step 3 */}
                                    <div className="flex relative">
                                        <div className="w-20 text-right pr-4 pt-1">
                                            <div className="text-xs text-slate-500 font-medium">July 29, 2025</div>
                                            <div className="text-[10px] text-slate-400">03:00 PM</div>
                                        </div>
                                        <div className="relative z-10 flex items-center justify-center w-6 h-6 rounded-full bg-white border-2 border-orange-500 text-orange-500 shrink-0 mt-0.5">
                                            <Package className="w-3 h-3" />
                                        </div>
                                        <div className="pl-4 pb-2">
                                            <div className="font-semibold text-slate-900 text-sm">Aduaneira</div>
                                            <div className="text-xs text-slate-400 mt-0.5">En route to the distribution<br/>center</div>
                                        </div>
                                    </div>
                                    
                                    {/* Step 4 */}
                                    <div className="flex relative">
                                        <div className="w-20 text-right pr-4 pt-1">
                                            <div className="text-xs text-slate-500 font-medium">July 30, 2025</div>
                                            <div className="text-[10px] text-slate-400">11:00 AM</div>
                                        </div>
                                        <div className="relative z-10 flex items-center justify-center w-6 h-6 rounded-full bg-white border-2 border-orange-500 text-orange-500 shrink-0 mt-0.5">
                                            <Truck className="w-3 h-3" />
                                        </div>
                                        <div className="pl-4">
                                            <div className="font-semibold text-slate-900 text-sm">Entregue</div>
                                            <div className="text-xs text-slate-400 mt-0.5">Package picked up from the<br/>warehouse</div>
                                        </div>
                                    </div>

                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <EditDispatchDialog
                open={isDispatchDialogOpen}
                onOpenChange={setIsDispatchDialogOpen}
                operation={activeOperation}
                onSave={(updated) => {
                    setActiveOperation(updated);
                    // Also update activeOrder if needed, but dispatch fields are in operation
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
        </div>
    );
}
