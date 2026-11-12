'use client';

import { useState } from 'react';
import { ImportOperation, PurchaseOrder, PurchaseItem, updateItem, updateOperationItem, createOrder } from '@/api/purchase';
import { Button } from '@/components/ui/button';

import { Zap, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";


interface Props {
    operation: ImportOperation;
    containers: PurchaseOrder[];
    containerType?: string;
    onComplete: () => void;
}

export function SmartDistributeButton({ operation, containers, containerType, onComplete }: Props) {
    const [loading, setLoading] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const purchaseConfigs = usePurchaseConfigs();

    const CONTAINER_CAPACITY: Record<string, number> = {
        "20'": purchaseConfigs.cbm_20dry,
        "40'": purchaseConfigs.cbm_40std,
        "40' HC": purchaseConfigs.cbm_40hc,
        "40' NOR": purchaseConfigs.cbm_40nor,
        "20' Reefer": purchaseConfigs.cbm_20reefer,
        "40' Reefer": purchaseConfigs.cbm_40reefer,
    };
    const capacity = CONTAINER_CAPACITY[containerType || "40' HC"] || purchaseConfigs.cbm_40hc;

    // Collect all items across all containers AND unassigned items from the operation
    const allItems: Array<PurchaseItem & { sourceOrderId: number | null }> = [];
    
    operation.items?.forEach(item => {
        allItems.push({ ...item, sourceOrderId: null });
    });

    containers.forEach(c => {
        c.items?.forEach(item => {
            allItems.push({ ...item, sourceOrderId: c.id });
        });
    });

    const totalItems = allItems.length;
    const totalContainers = containers.length;

    if (totalItems < 1) return null;

    async function handleDistribute() {
        setIsConfirmOpen(false);
        setLoading(true);
        try {
            // FFD Algorithm: First Fit Decreasing by CBM
            const sortedItems = [...allItems].sort(
                (a, b) => (b.total_cbm || 0) - (a.total_cbm || 0)
            );

            // Initialize bins (containers) with their IDs and remaining capacity
            const bins = containers.map(c => ({
                orderId: c.id,
                isNew: false,
                remaining: capacity,
                items: [] as typeof sortedItems,
            }));

            // Assign each item to the first bin that fits
            for (const item of sortedItems) {
                const itemCbm = item.total_cbm || 0;
                let bin = bins.find(b => b.remaining >= itemCbm);
                
                if (!bin) {
                    // Create a new virtual bin
                    bin = {
                        orderId: -1, // Will be replaced after creation
                        isNew: true,
                        remaining: capacity,
                        items: [],
                    };
                    bins.push(bin);
                }
                
                bin.remaining -= itemCbm;
                bin.items.push(item);
            }

            // Create required physical containers
            let currentContainerNumber = containers.length;
            for (const bin of bins) {
                if (bin.isNew && bin.items.length > 0) {
                    currentContainerNumber++;
                    const newOrder = await createOrder({
                        name: `${operation.name}-CTN-${String(currentContainerNumber).padStart(2, '0')}`,
                        status: 'planning',
                        exchange_rate: operation.exchange_rate || 5.2,
                        operation_id: operation.id,
                    } as any);
                    bin.orderId = newOrder.id;
                }
            }

            // Apply changes — only move items that changed containers
            let movedCount = 0;
            for (const bin of bins) {
                if (bin.items.length === 0) continue;
                for (const item of bin.items) {
                    if (item.sourceOrderId !== bin.orderId) {
                        if (item.sourceOrderId === null) {
                            // Import and use updateOperationItem (we need to ensure it's imported)
                            await updateOperationItem(operation.id, item.id, {
                                order_id: bin.orderId,
                            } as any);
                        } else {
                            await updateItem(item.sourceOrderId, item.id, {
                                order_id: bin.orderId,
                            } as any);
                        }
                        movedCount++;
                    }
                }
            }

            if (movedCount === 0) {
                toast.info('Produtos já estão otimamente distribuídos!');
            } else {
                toast.success(`${movedCount} produto${movedCount > 1 ? 's' : ''} redistribuído${movedCount > 1 ? 's' : ''} e contêineres organizados!`);
            }

            onComplete();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao redistribuir produtos');
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <Button
                size="sm"
                onClick={() => setIsConfirmOpen(true)}
                disabled={loading}
                className="h-8 bg-primary text-primary-foreground hover:bg-primary/90 gap-2 font-bold text-[11px] tracking-wide rounded-lg transition-all px-4"
            >
                {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                    <Zap className="w-3.5 h-3.5" />
                )}
                Distribuir Produtos
            </Button>

            <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
                <AlertDialogContent className="sm:max-w-md border-border shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
                            <div className="w-8 h-8 rounded-full bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center shrink-0">
                                <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Otimizar Distribuição?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="text-sm text-muted-foreground pt-2 leading-relaxed space-y-3">
                                <p>
                                    Você está prestes a redistribuir <strong className="text-foreground font-bold">{totalItems} produtos</strong> entre <strong className="text-foreground font-bold">{totalContainers} contêineres</strong>.
                                </p>
                                <div className="bg-muted/50 p-3 rounded-lg border border-border text-[13px]">
                                    <ul className="space-y-1">
                                        <li className="flex justify-between">
                                            <span>Algoritmo:</span>
                                            <span className="font-mono font-bold text-foreground">FFD (CBM Priority)</span>
                                        </li>
                                        <li className="flex justify-between">
                                            <span>Capacidade Alvo:</span>
                                            <span className="font-mono font-bold text-foreground">{capacity} m³</span>
                                        </li>
                                    </ul>
                                </div>
                                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium italic">
                                    * Esta ação moverá os produtos entre contêineres, mas pode ser revertida manualmente movendo os itens de volta.
                                </p>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 mt-4">
                        <AlertDialogCancel className="rounded-lg border-border text-foreground/80 hover:bg-muted font-semibold h-10 px-4">
                            Agora não
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                handleDistribute();
                            }}
                            className="bg-amber-600 text-white hover:bg-amber-700 rounded-lg font-bold h-10 px-6 transition-colors shadow-amber-100"
                        >
                            Sim, Otimizar
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
