'use client';

import { useState } from 'react';
import { PurchaseOrder, PurchaseItem, updateItem } from '@/api/purchase';
import { Button } from '@/components/ui/button';
import { Zap, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { usePurchaseConfigs } from '@/hooks/use-app-config';


interface Props {
    containers: PurchaseOrder[];
    containerType?: string;
    onComplete: () => void;
}

export function SmartDistributeButton({ containers, containerType, onComplete }: Props) {
    const [loading, setLoading] = useState(false);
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

    // Collect all items across all containers
    const allItems: Array<PurchaseItem & { sourceOrderId: number }> = [];
    containers.forEach(c => {
        c.items?.forEach(item => {
            allItems.push({ ...item, sourceOrderId: c.id });
        });
    });

    const totalItems = allItems.length;
    const totalContainers = containers.length;

    if (totalItems < 2 || totalContainers < 2) return null;

    async function handleDistribute() {
        const confirmed = confirm(
            `Redistribuir ${totalItems} produtos entre ${totalContainers} contêineres usando otimização por CBM?\n\nCapacidade por contêiner: ${capacity} m³\n\nEsta ação é reversível manualmente.`
        );
        if (!confirmed) return;

        setLoading(true);
        try {
            // FFD Algorithm: First Fit Decreasing by CBM
            const sortedItems = [...allItems].sort(
                (a, b) => (b.total_cbm || 0) - (a.total_cbm || 0)
            );

            // Initialize bins (containers) with their IDs and remaining capacity
            const bins = containers.map(c => ({
                orderId: c.id,
                remaining: capacity,
                items: [] as typeof sortedItems,
            }));

            // Assign each item to the first bin that fits
            for (const item of sortedItems) {
                const itemCbm = item.total_cbm || 0;
                const bin = bins.find(b => b.remaining >= itemCbm);
                if (bin) {
                    bin.remaining -= itemCbm;
                    bin.items.push(item);
                } else {
                    // Doesn't fit anywhere — put in the bin with most space
                    const mostSpace = bins.reduce((a, b) => a.remaining > b.remaining ? a : b);
                    mostSpace.remaining -= itemCbm;
                    mostSpace.items.push(item);
                }
            }

            // Apply changes — only move items that changed containers
            let movedCount = 0;
            for (const bin of bins) {
                for (const item of bin.items) {
                    if (item.sourceOrderId !== bin.orderId) {
                        await updateItem(item.sourceOrderId, item.id, {
                            order_id: bin.orderId,
                        } as any);
                        movedCount++;
                    }
                }
            }

            if (movedCount === 0) {
                toast.info('Produtos já estão otimamente distribuídos!');
            } else {
                toast.success(`${movedCount} produto${movedCount > 1 ? 's' : ''} redistribuído${movedCount > 1 ? 's' : ''}!`);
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
        <Button
            variant="outline"
            size="sm"
            onClick={handleDistribute}
            disabled={loading}
            className="h-9 border-amber-200 text-amber-700 hover:bg-amber-50 gap-2"
        >
            {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
                <Zap className="w-3.5 h-3.5" />
            )}
            Distribuir Produtos
        </Button>
    );
}
