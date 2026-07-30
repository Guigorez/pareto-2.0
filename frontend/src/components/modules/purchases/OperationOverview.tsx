'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Settings, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImportOperation, PurchaseOrder, PurchaseItem, getOperation, createOrder, updateOperation, deleteOperationItem, deleteItem } from '@/api/purchase';
import { toast } from 'sonner';
import { usePurchaseConfigs } from '@/hooks/use-app-config';

import { OperationKPIs } from './OperationKPIs';
import { ImportTimeline } from './ImportTimeline';
import { OperationProductsGrid } from './OperationProductsGrid';
import { AddProductDialog } from './AddProductDialog';
import { ContainerCarousel } from './ContainerCarousel';
import { ProductDrawer } from './ProductDrawer';
import { EditContainerDialog } from './EditContainerDialog';
import { EditProductDialog } from './EditProductDialog';
import { SmartDistributeButton } from './SmartDistributeButton';
import { ProductDetailModal } from './ProductDetailModal';

interface Props {
    operationId: number;
}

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

export function OperationOverview({ operationId }: Props) {
    const router = useRouter();
    const [operation, setOperation] = useState<ImportOperation | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAddProductOpen, setIsAddProductOpen] = useState(false);
    const [selectedContainer, setSelectedContainer] = useState<PurchaseOrder | null>(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [editingContainer, setEditingContainer] = useState<PurchaseOrder | null>(null);
    const [isEditContainerOpen, setIsEditContainerOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<PurchaseItem | null>(null);
    const [isEditProductOpen, setIsEditProductOpen] = useState(false);
    const [detailProduct, setDetailProduct] = useState<PurchaseItem | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);


    const purchaseConfigs = usePurchaseConfigs();

    function generateVirtualContainers(op: ImportOperation | null, capacity: number): PurchaseOrder[] {
        if (!op) return [];

        const rawItems = [...(op.items || []), ...(op.containers?.flatMap(c => c.items || []) || [])];
        const allItems = aggregateItems(rawItems);
        
        const sortedItems = [...allItems].sort((a, b) => (b.total_cbm || 0) - (a.total_cbm || 0));
        const bins: PurchaseOrder[] = [];

        for (const item of sortedItems) {
            let remainingItem = { ...item };
            
            while (remainingItem && (remainingItem.quantity || 0) > 0) {
                let placed = false;

                for (let bin of bins) {
                    const binCurrentCbm = (bin.items || []).reduce((acc, i) => acc + (i.total_cbm || 0), 0);
                    const binFreeSpace = capacity - binCurrentCbm;

                    if (binFreeSpace <= 0.01) continue;

                    const itemCbm = remainingItem.total_cbm || 0;
                    
                    if (itemCbm <= binFreeSpace + 0.01) {
                        // Fits entirely
                        bin.items!.push({ ...remainingItem });
                        remainingItem.quantity = 0;
                        placed = true;
                        break;
                    } else {
                        // Check if we can fit at least one unit
                        const fraction = binFreeSpace / itemCbm;
                        const fitQuantity = Math.floor((remainingItem.quantity || 0) * fraction);

                        if (fitQuantity > 0) {
                            const fitChunk = { ...remainingItem };
                            const realFraction = fitQuantity / (remainingItem.quantity || 1);
                            fitChunk.quantity = fitQuantity;
                            fitChunk.total_cbm = itemCbm * realFraction;
                            fitChunk.total_gross_weight = (remainingItem.total_gross_weight || 0) * realFraction;
                            fitChunk.total_net_weight = (remainingItem.total_net_weight || 0) * realFraction;
                            fitChunk.total_fob = (remainingItem.total_fob || 0) * realFraction;
                            
                            bin.items!.push(fitChunk);

                            remainingItem.quantity -= fitQuantity;
                            remainingItem.total_cbm -= fitChunk.total_cbm;
                            remainingItem.total_gross_weight = (remainingItem.total_gross_weight || 0) - fitChunk.total_gross_weight;
                            remainingItem.total_net_weight = (remainingItem.total_net_weight || 0) - fitChunk.total_net_weight;
                            remainingItem.total_fob = (remainingItem.total_fob || 0) - fitChunk.total_fob;

                            placed = true;
                            break;
                        }
                    }
                }

                if (!placed) {
                    const newBin = {
                        id: -(bins.length + 2),
                        operation_id: op.id,
                        name: `${op.name}-CTN-${String(bins.length + 1).padStart(2, '0')}`,
                        status: op.status,
                        items: [],
                    } as unknown as PurchaseOrder;

                    // Escape hatch: if a single unit is larger than the container capacity, 
                    // it will never fit anywhere. Force it into the new bin and break to avoid infinite loop.
                    const singleUnitCbm = (remainingItem.total_cbm || 0) / (remainingItem.quantity || 1);
                    if (singleUnitCbm > capacity + 0.01) {
                        newBin.items!.push(remainingItem);
                        bins.push(newBin);
                        break;
                    } else {
                        bins.push(newBin);
                    }
                }
            }
        }
        return bins;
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
                
                // Sum quantities
                g.quantity = (g.quantity || 0) + (item.quantity || 0);
                g.carton_quantity = (g.carton_quantity || 0) + (item.carton_quantity || 0);
                
                // Sum values
                g.total_exw = (g.total_exw || 0) + (item.total_exw || 0);
                g.total_fob = (g.total_fob || 0) + (item.total_fob || 0);
                g.fob_30_percent = (g.fob_30_percent || 0) + (item.fob_30_percent || 0);
                g.fob_70_percent = (g.fob_70_percent || 0) + (item.fob_70_percent || 0);
                
                // Sum payments
                g.total_payment = (g.total_payment || 0) + (item.total_payment || 0);
                g.payment_exw = (g.payment_exw || 0) + (item.payment_exw || 0);
                g.payment_est = (g.payment_est || 0) + (item.payment_est || 0);
                g.payment_100_usd = (g.payment_100_usd || 0) + (item.payment_100_usd || 0);
                
                // Sum CBM and Weights
                g.total_cbm = (g.total_cbm || 0) + (item.total_cbm || 0);
                g.total_net_weight = (g.total_net_weight || 0) + (item.total_net_weight || 0);
                g.total_gross_weight = (g.total_gross_weight || 0) + (item.total_gross_weight || 0);
                
                // Costs
                g.freight_cost = (g.freight_cost || 0) + (item.freight_cost || 0);
                g.freight_di = (g.freight_di || 0) + (item.freight_di || 0);
                g.thc_cost = (g.thc_cost || 0) + (item.thc_cost || 0);
                g.insurance_cost = (g.insurance_cost || 0) + (item.insurance_cost || 0);
                g.insurance_di = (g.insurance_di || 0) + (item.insurance_di || 0);
                g.customs_value = (g.customs_value || 0) + (item.customs_value || 0);
                
                // Taxes
                g.ii_value = (g.ii_value || 0) + (item.ii_value || 0);
                g.ipi_value = (g.ipi_value || 0) + (item.ipi_value || 0);
                g.pis_value = (g.pis_value || 0) + (item.pis_value || 0);
                g.cofins_value = (g.cofins_value || 0) + (item.cofins_value || 0);
                g.siscomex_value = (g.siscomex_value || 0) + (item.siscomex_value || 0);
                g.total_di_taxes = (g.total_di_taxes || 0) + (item.total_di_taxes || 0);
                
                // Brazil Man & Final
                g.brazil_man_cost = (g.brazil_man_cost || 0) + (item.brazil_man_cost || 0);
                g.enter_invoice = (g.enter_invoice || 0) + (item.enter_invoice || 0);
                g.products_value_brl = (g.products_value_brl || 0) + (item.products_value_brl || 0);
                g.icms_value = (g.icms_value || 0) + (item.icms_value || 0);
                
                g.total_import_cost = (g.total_import_cost || 0) + (item.total_import_cost || 0);
                g.real_total_import_cost = (g.real_total_import_cost || 0) + (item.real_total_import_cost || 0);
                g.final_total_cost = (g.final_total_cost || 0) + (item.final_total_cost || 0);
                
                // Margins
                g.margin_contribution = (g.margin_contribution || 0) + (item.margin_contribution || 0);
                g.margin_net = (g.margin_net || 0) + (item.margin_net || 0);
                g.margin_no_difal = (g.margin_no_difal || 0) + (item.margin_no_difal || 0);
                
                // Variants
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
                g.unit_import_cost = g.total_import_cost / g.quantity;
                g.unit_final_cost = g.final_total_cost / g.quantity;
            }
        });
        return result;
    }

    function buildVisaoGeral(op: ImportOperation): PurchaseOrder {
        const containers = op.containers || [];
        const opItems = op.items || [];
        const rawItems = [...opItems, ...containers.flatMap(c => c.items || [])];
        const allItems = aggregateItems(rawItems);

        const total_products_value = rawItems.reduce((acc, i) => acc + (i.total_fob || ((i.quantity || 0) * (i.unit_fob || 0)) || 0), 0);
        const total_import_cost = rawItems.reduce((acc, i) => acc + (i.real_total_import_cost || i.total_import_cost || 0), 0);
        const final_total_cost = rawItems.reduce((acc, i) => acc + (i.final_total_cost || 0), 0);
        const total_freight = rawItems.reduce((acc, i) => acc + (i.freight_cost || 0), 0);
        const total_insurance = rawItems.reduce((acc, i) => acc + (i.insurance_cost || 0), 0);
        const total_cif = rawItems.reduce((acc, i) => acc + (i.customs_value || 0), 0);
        const total_ii = rawItems.reduce((acc, i) => acc + (i.ii_value || 0), 0);
        const total_ipi = rawItems.reduce((acc, i) => acc + (i.ipi_value || 0), 0);
        const total_pis = rawItems.reduce((acc, i) => acc + (i.pis_value || 0), 0);
        const total_cofins = rawItems.reduce((acc, i) => acc + (i.cofins_value || 0), 0);
        const total_siscomex = rawItems.reduce((acc, i) => acc + (i.siscomex_value || 0), 0);
        const total_di_taxes = rawItems.reduce((acc, i) => acc + (i.total_di_taxes || 0), 0);
        const total_handling = rawItems.reduce((acc, i) => acc + (i.handling_cost || 0), 0);

        return {
            id: -1,
            operation_id: op.id,
            name: 'Visão Geral (Todos)',
            status: op.status || 'planning',
            exchange_rate: op.exchange_rate,
            total_products_value,
            total_freight,
            total_insurance,
            total_cif,
            total_ii,
            total_ipi,
            total_pis,
            total_cofins,
            total_siscomex,
            total_di_taxes,
            total_handling,
            total_import_cost,
            final_total_cost,
            items: allItems,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        } as PurchaseOrder;
    }

    useEffect(() => {
        loadOperation();
    }, [operationId]);

    async function loadOperation(silent: boolean | any = false) {
        const isSilent = silent === true;
        if (!isSilent) setLoading(true);
        try {
            const data = await getOperation(operationId);
            setOperation(data);

            // Auto-select Visão Geral by default or keep current selected container
            setSelectedContainer(prev => {
                if (prev && prev.id !== -1) {
                    const found = data.containers?.find(c => c.id === prev.id);
                    if (found) return found;
                }
                return buildVisaoGeral(data);
            });
        } catch (error) {
            console.error(error);
            toast.error('Erro ao carregar operação', {
                description: 'Verifique a conexão ou recarregue a página.'
            });
        } finally {
            setLoading(false);
        }
    }

    function handleContainerSelect(container: PurchaseOrder) {
        setSelectedContainer(container);
    }

    function handleContainerClick() {
        setIsDrawerOpen(true);
    }

    function handleEditContainer(container: PurchaseOrder) {
        setEditingContainer(container);
        setIsEditContainerOpen(true);
    }

    function handleEditProduct(item: PurchaseItem) {
        setEditingProduct(item);
        setIsEditProductOpen(true);
    }

    function handleDetailProduct(item: PurchaseItem) {
        setDetailProduct(item);
        setIsDetailOpen(true);
    }

    // Removed manual add container since it is now automatic
    const handleAddContainer = undefined;

    async function handleCalculationModeChange(mode: string) {
        if (!operation) return;
        try {
            await updateOperation(operation.id, { calculation_mode: mode });
            await loadOperation(true);
            toast.success('Base de cálculo atualizada!');
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar base de cálculo');
        }
    }

    async function handleDeleteProduct(productName: string) {
        if (!operation) return;
        if (!confirm(`Deseja realmente excluir todos os itens do produto "${productName}" desta operação e de todos os contêineres?`)) return;

        setLoading(true);
        try {
            // Find all items in Visão Geral
            const operationItems = operation.items?.filter(item => {
                const name = (item.product_name || "").replace(/[\s\u00a0]+/g, ' ').trim();
                const desc = (item.description || "").replace(/[\s\u00a0]+/g, ' ').trim();
                const code = (item.product_code || "").replace(/[\s\u00a0]+/g, ' ').trim();
                const displayName = name || desc || code || "Produto Sem Nome";
                return displayName === productName;
            }) || [];

            // Find all items in all containers
            const containerItems: { orderId: number, itemId: number }[] = [];
            (operation.containers || []).forEach(container => {
                (container.items || []).forEach(item => {
                    const name = (item.product_name || "").replace(/[\s\u00a0]+/g, ' ').trim();
                    const desc = (item.description || "").replace(/[\s\u00a0]+/g, ' ').trim();
                    const code = (item.product_code || "").replace(/[\s\u00a0]+/g, ' ').trim();
                    const displayName = name || desc || code || "Produto Sem Nome";
                    if (displayName === productName) {
                        containerItems.push({ orderId: container.id, itemId: item.id! });
                    }
                });
            });

            // Delete all matching items in parallel
            const deletePromises: Promise<void>[] = [];
            
            for (const item of operationItems) {
                if (item.id) {
                    deletePromises.push(deleteOperationItem(operation.id, item.id));
                }
            }

            for (const ci of containerItems) {
                deletePromises.push(deleteItem(ci.orderId, ci.itemId));
            }

            await Promise.all(deletePromises);
            toast.success(`Produto "${productName}" excluído com sucesso!`);
            await loadOperation(true);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao excluir o produto');
        } finally {
            setLoading(false);
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                    <span className="text-sm font-semibold text-white/90 drop-shadow-md">Loading...</span>
                </div>
            </div>
        );
    }

    if (!operation) {
        return (
            <div className="text-center py-20">
                <p className="text-slate-500">Operação não encontrada.</p>
                <Button variant="ghost" onClick={() => router.push('/compras')} className="mt-4">
                    Voltar para Importações
                </Button>
            </div>
        );
    }

    const containerType = operation.container_type || "40' HC";
    const capacity = {
        "20'": purchaseConfigs.cbm_20dry,
        "40'": purchaseConfigs.cbm_40std,
        "40' HC": purchaseConfigs.cbm_40hc,
        "40' NOR": purchaseConfigs.cbm_40nor,
        "20' Reefer": purchaseConfigs.cbm_20reefer,
        "40' Reefer": purchaseConfigs.cbm_40reefer,
    }[containerType] || purchaseConfigs.cbm_40hc;

    const visaoGeralContainer = buildVisaoGeral(operation);
    const virtualContainers = generateVirtualContainers(operation, capacity);

    return (
        <div className="space-y-6 pb-12">
            {/* Operation Header */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white px-5 py-4 rounded-2xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Base de Cálculo</h3>
                    <p className="text-[11px] font-medium text-slate-500 mt-1">Defina qual base será considerada para os cálculos desta operação.</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex items-center p-0.5 bg-slate-100/80 border border-slate-200/60 rounded-lg">
                        <button
                            onClick={() => handleCalculationModeChange('premissas')}
                            className={`px-4 py-1.5 text-[11px] font-bold rounded-md transition-all tracking-wide ${
                                operation.calculation_mode === 'premissas' || !operation.calculation_mode
                                    ? 'bg-white text-slate-800 shadow-sm border border-slate-200/50'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            Premissas
                        </button>
                        <button
                            onClick={() => handleCalculationModeChange('preco_definitivo')}
                            className={`px-4 py-1.5 text-[11px] font-bold rounded-md transition-all tracking-wide ${
                                operation.calculation_mode === 'preco_definitivo'
                                    ? 'bg-white text-slate-800 shadow-sm border border-slate-200/50'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            Preço Definitivo
                        </button>
                    </div>
                    
                    <div className="h-6 w-px bg-slate-200"></div>

                    <AddProductDialog
                        container={visaoGeralContainer}
                        allContainers={virtualContainers}
                        onSuccess={loadOperation}
                        open={isAddProductOpen}
                        onOpenChange={setIsAddProductOpen}
                        trigger={<span className="hidden"></span>}
                    />
                </div>
            </div>

            {/* KPIs */}
            <OperationKPIs operation={operation} />


            {/* Products Grid (Replaces old ContainerViewer) */}
            <OperationProductsGrid 
                operation={operation} 
                selectedContainer={selectedContainer} 
                onAddProductClick={(!selectedContainer || selectedContainer.id === -1) ? () => setIsAddProductOpen(true) : undefined}
                onEditProductClick={handleEditProduct}
                onDetailProductClick={handleDetailProduct}
                onDeleteProductClick={handleDeleteProduct}
            />

            {/* Container Carousel */}
            <ContainerCarousel
                capacity={capacity}
                containers={[
                    visaoGeralContainer,
                    ...virtualContainers
                ]}
                selectedId={selectedContainer?.id || null}
                onSelect={handleContainerSelect}
                onAddContainer={handleAddContainer}
                onEditContainer={handleEditContainer}
                onDataChanged={loadOperation}
            />

            {/* Import Timeline + Two-Grid */}
            <ImportTimeline
                operation={operation}
                virtualContainers={virtualContainers}
                onDataChanged={loadOperation}
            />

            {/* Product Drawer */}
            <ProductDrawer
                container={selectedContainer}
                allContainers={virtualContainers}
                open={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                onDataChanged={loadOperation}
            />

            {/* Edit Container Dialog */}
            {editingContainer && (
                <EditContainerDialog
                    order={editingContainer}
                    open={isEditContainerOpen}
                    onOpenChange={setIsEditContainerOpen}
                    onSuccess={loadOperation}
                />
            )}

            {/* Edit Product Dialog */}
            {editingProduct && (
                <EditProductDialog
                    item={editingProduct}
                    container={selectedContainer}
                    open={isEditProductOpen}
                    onOpenChange={setIsEditProductOpen}
                    onSuccess={loadOperation}
                />
            )}

            {/* Product Detail Modal */}
            {detailProduct && (
                <ProductDetailModal
                    item={detailProduct}
                    exchangeRate={operation?.exchange_rate || 5.80}
                    open={isDetailOpen}
                    onOpenChange={setIsDetailOpen}
                    onSuccess={loadOperation}
                />
            )}
        </div>
    );
}
