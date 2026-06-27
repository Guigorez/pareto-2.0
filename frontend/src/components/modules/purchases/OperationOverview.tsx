'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Settings, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImportOperation, PurchaseOrder, PurchaseItem, getOperation, createOrder, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';

import { OperationKPIs } from './OperationKPIs';
import { ImportTimeline } from './ImportTimeline';
import { ContainerViewer } from './ContainerViewerNew';
import { ContainerCarousel } from './ContainerCarousel';
import { ProductDrawer } from './ProductDrawer';
import { EditContainerDialog } from './EditContainerDialog';
import { SmartDistributeButton } from './SmartDistributeButton';

interface Props {
    operationId: number;
}

export function OperationOverview({ operationId }: Props) {
    const router = useRouter();
    const [operation, setOperation] = useState<ImportOperation | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedContainer, setSelectedContainer] = useState<PurchaseOrder | null>(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [editingContainer, setEditingContainer] = useState<PurchaseOrder | null>(null);
    const [isEditContainerOpen, setIsEditContainerOpen] = useState(false);


    function aggregateItems(items: PurchaseItem[]): PurchaseItem[] {
        const grouped = new Map<string, PurchaseItem>();
        
        items.forEach(item => {
            const key = `${item.product_name || ''}`;
            if (!grouped.has(key)) {
                grouped.set(key, JSON.parse(JSON.stringify(item)));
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
        const sum = (field: keyof PurchaseOrder) =>
            containers.reduce((acc, c) => acc + (Number(c[field]) || 0), 0);

        return {
            id: -1,
            name: 'Visão Geral (Todos)',
            status: op.status || 'planning',
            exchange_rate: op.exchange_rate,
            total_products_value: sum('total_products_value'),
            total_freight: sum('total_freight'),
            total_insurance: sum('total_insurance'),
            total_cif: sum('total_cif'),
            total_ii: sum('total_ii'),
            total_ipi: sum('total_ipi'),
            total_pis: sum('total_pis'),
            total_cofins: sum('total_cofins'),
            total_siscomex: sum('total_siscomex'),
            total_di_taxes: sum('total_di_taxes'),
            total_handling: sum('total_handling'),
            total_import_cost: sum('total_import_cost'),
            final_total_cost: sum('final_total_cost'),
            items: aggregateItems(containers.flatMap(c => c.items || [])),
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

            // Auto-select first container or keep current selection
            if (data.containers && data.containers.length > 0) {
                if (selectedContainer?.id === -1) {
                    // Preserve Visão Geral with fresh data
                    setSelectedContainer(buildVisaoGeral(data));
                } else {
                    const keep = selectedContainer
                        ? data.containers.find(c => c.id === selectedContainer.id)
                        : null;
                    setSelectedContainer(keep || buildVisaoGeral(data));
                }
            } else {
                setSelectedContainer(null);
            }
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

    async function handleAddContainer() {
        if (!operation) return;
        try {
            const containerNumber = (operation.containers?.length || 0) + 1;
            const newOrder = await createOrder({
                name: `${operation.name}-CTN-${String(containerNumber).padStart(2, '0')}`,
                status: 'planning',
                exchange_rate: operation.exchange_rate || 5.2,
                operation_id: operation.id,
            } as any);
            toast.success('Contêiner criado!');
            const updatedOp = await getOperation(operationId);
            setOperation(updatedOp);
            const newContainer = updatedOp.containers?.find(c => c.id === newOrder.id)
                || updatedOp.containers?.[updatedOp.containers.length - 1];
            if (newContainer) {
                setSelectedContainer(newContainer);
            }
        } catch (error) {
            console.error(error);
            toast.error('Erro ao criar contêiner', {
                description: 'Falha de comunicação com o servidor de compras.'
            });
        }
    }

    async function handleCalculationModeChange(mode: string) {
        if (!operation) return;
        try {
            const updated = await updateOperation(operation.id, { calculation_mode: mode });
            setOperation({ ...operation, calculation_mode: mode });
            toast.success('Base de cálculo atualizada!');
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar base de cálculo');
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
                    <span className="text-sm text-slate-400 font-medium">Carregando operação...</span>
                </div>
            </div>
        );
    }

    if (!operation) {
        return (
            <div className="text-center py-20">
                <p className="text-slate-500">Operação não encontrada.</p>
                <Button variant="ghost" onClick={() => router.push('/purchases')} className="mt-4">
                    Voltar para Importações
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-12">
            {/* Operation Header */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white px-5 py-4 rounded-2xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Base de Cálculo</h3>
                    <p className="text-[11px] font-medium text-slate-500 mt-1">Defina qual base será considerada para os cálculos desta operação.</p>
                </div>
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
            </div>

            {/* KPIs */}
            <OperationKPIs operation={operation} />

            {/* Container Viewer (Hero Section) */}
            <div className="flex justify-end mb-2">
                <SmartDistributeButton 
                    operation={operation}
                    containers={operation.containers || []} 
                    containerType={operation.container_type} 
                    onComplete={loadOperation} 
                />
            </div>
            <ContainerViewer
                container={selectedContainer}
                onClick={handleContainerClick}
            />

            {/* Container Carousel */}
            <ContainerCarousel
                containers={[
                    buildVisaoGeral(operation),
                    ...(operation.containers || [])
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
                onDataChanged={loadOperation}
            />

            {/* Product Drawer */}
            <ProductDrawer
                container={selectedContainer}
                allContainers={operation.containers || []}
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
        </div>
    );
}
