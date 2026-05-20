'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Settings, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImportOperation, PurchaseOrder, getOperation, createOrder, updateOperation } from '@/api/purchase';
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
            items: containers.flatMap(c => c.items || []),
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
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                    <h3 className="text-sm font-bold text-slate-800">Base de Cálculo</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Defina qual base será considerada para os cálculos desta operação.</p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100/50 border border-slate-200 rounded-lg">
                    <button
                        onClick={() => handleCalculationModeChange('premissas')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                            operation.calculation_mode === 'premissas' || !operation.calculation_mode
                                ? 'bg-white text-slate-800 shadow-sm border border-slate-200'
                                : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        Premissas
                    </button>
                    <button
                        onClick={() => handleCalculationModeChange('preco_definitivo')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                            operation.calculation_mode === 'preco_definitivo'
                                ? 'bg-white text-slate-800 shadow-sm border border-slate-200'
                                : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        Preço Definitivo
                    </button>
                </div>
            </div>

            {/* KPIs */}
            <OperationKPIs operation={operation} />

            {/* Container Viewer (Hero Section) */}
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
