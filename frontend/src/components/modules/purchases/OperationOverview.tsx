'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Settings, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImportOperation, PurchaseOrder, getOperation, createOrder } from '@/api/purchase';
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

    useEffect(() => {
        loadOperation();
    }, [operationId]);

    async function loadOperation() {
        setLoading(true);
        try {
            const data = await getOperation(operationId);
            setOperation(data);

            // Auto-select first container or keep current selection
            if (data.containers && data.containers.length > 0) {
                const keep = selectedContainer
                    ? data.containers.find(c => c.id === selectedContainer.id)
                    : null;
                setSelectedContainer(keep || data.containers[0]);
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


            {/* KPIs */}
            <OperationKPIs operation={operation} />

            {/* Container Viewer (Hero Section) */}
            <ContainerViewer
                container={selectedContainer}
                onClick={handleContainerClick}
            />

            {/* Container Carousel */}
            <ContainerCarousel
                containers={operation.containers || []}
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
