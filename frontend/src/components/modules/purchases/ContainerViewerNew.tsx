'use client';

import { PurchaseOrder, PurchaseItem } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { MousePointerClick, Box, Package } from 'lucide-react';
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { Skeleton } from '@/components/ui/skeleton';

interface Props {
    container: PurchaseOrder | null;
    onClick: () => void;
}

const CONTAINER_CAPACITY_DEFAULTS: Record<string, number> = {
    "20'": 25.0,
    "40'": 67.5,
    "40' HC": 68.0,
    "40' NOR": 67.5,
    "20' Reefer": 28.3,
    "40' Reefer": 59.3,
};

const PRODUCT_COLORS = [
    'bg-blue-200 border-blue-400 text-blue-700',
    'bg-emerald-200 border-emerald-400 text-emerald-700',
    'bg-amber-200 border-amber-400 text-amber-700',
    'bg-rose-200 border-rose-400 text-rose-700',
    'bg-cyan-200 border-cyan-400 text-cyan-700',
    'bg-indigo-200 border-indigo-400 text-indigo-700',
    'bg-purple-200 border-purple-400 text-purple-700',
    'bg-orange-200 border-orange-400 text-orange-700',
];

function ProductBlock({ item, containerCapacity }: { item: PurchaseItem; containerCapacity: number }) {
    // Scale width based on the item's CBM relative to CONTAINER capacity
    const itemCbm = item.total_cbm || 0;
    const widthPercent = Math.max(5, (itemCbm / containerCapacity) * 100);
    const colorClass = PRODUCT_COLORS[(item.id || 0) % PRODUCT_COLORS.length];

    return (
        <div
            className={cn(
                'h-full rounded-sm border-2 flex items-center justify-center px-1 hover:opacity-100 hover:scale-[1.02] hover:z-10 transition-all cursor-pointer',
                colorClass
            )}
            style={{ width: `${widthPercent}%`, minWidth: '40px' }}
            title={`${item.product_name} — ${itemCbm.toFixed(2)} m³ (${((itemCbm / containerCapacity) * 100).toFixed(0)}%)`}
        >
            <div className="text-center overflow-hidden">
                <span className="block text-[9px] font-bold truncate leading-tight">
                    {item.product_name?.split(' ').slice(0, 2).join(' ')}
                </span>
                <span className="block text-[8px] font-mono opacity-70">
                    {itemCbm.toFixed(1)} m³
                </span>
            </div>
        </div>
    );
}

export function ContainerViewer({ container, onClick }: Props) {
    const items = container?.items || [];
    const totalCbm = items.reduce((acc, i) => acc + (i.total_cbm || 0), 0);
    const purchaseConfigs = usePurchaseConfigs()
    const containerCapacity = purchaseConfigs.cbm_40hc; // default 40'HC from settings
    const occupancy = totalCbm > 0 ? Math.min(100, (totalCbm / containerCapacity) * 100) : 0;

    // Corrugated wall pattern
    const containerWallStyle = {
        backgroundImage: `repeating-linear-gradient(90deg, 
            transparent, transparent 29px, 
            rgba(0,0,0,0.04) 29px, rgba(0,0,0,0.04) 30px
        )`,
    };

    if (!container) {
        return (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden p-6 space-y-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Skeleton className="w-8 h-8 rounded-lg" />
                        <div>
                            <Skeleton className="h-4 w-32 mb-1" />
                            <Skeleton className="h-3 w-24" />
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="text-right">
                            <Skeleton className="h-3 w-12 mb-1 ml-auto" />
                            <Skeleton className="h-6 w-16" />
                        </div>
                        <Skeleton className="w-20 h-3 rounded-full" />
                    </div>
                </div>
                <Skeleton className="w-full aspect-[3/1] rounded-xl" />
            </div>
        );
    }

    return (
        <div
            className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden cursor-pointer group relative"
            onClick={onClick}
        >
            {/* Click hint */}
            <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/70 text-white text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                <MousePointerClick className="w-3.5 h-3.5" />
                Ver Produtos
            </div>

            {/* Top info bar */}
            <div className="flex items-center justify-between px-6 pt-5 pb-3">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                        <Box className="w-4 h-4 text-blue-500" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-slate-800">
                            {container?.name || 'Selecione um contêiner'}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                            40&apos; High Cube • {items.length} produto{items.length !== 1 ? 's' : ''}
                        </p>
                    </div>
                </div>

                {/* Occupancy bar */}
                <div className="flex items-center gap-3">
                    <div className="text-right">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Ocupação</span>
                        <span className={cn(
                            "text-lg font-extrabold",
                            occupancy > 90 ? 'text-red-500' : occupancy > 60 ? 'text-amber-500' : 'text-blue-600'
                        )}>
                            {occupancy.toFixed(0)}%
                        </span>
                    </div>
                    <div className="w-20 h-3 rounded-full bg-slate-100 overflow-hidden">
                        <div
                            className={cn(
                                "h-full rounded-full transition-all duration-700",
                                occupancy > 90 ? 'bg-red-400' : occupancy > 60 ? 'bg-amber-400' : 'bg-blue-400'
                            )}
                            style={{ width: `${occupancy}%` }}
                        />
                    </div>
                </div>
            </div>

            {/* Container illustration */}
            <div className="px-6 pb-6">
                <div
                    className="relative w-full aspect-[3/1] bg-slate-50 border-[3px] border-slate-300 rounded-xl shadow-inner overflow-hidden group-hover:border-blue-300 transition-colors"
                    style={containerWallStyle}
                >
                    {/* Top rail */}
                    <div className="absolute top-0 left-0 w-full h-1.5 bg-slate-300 z-10" />
                    {/* Bottom rail */}
                    <div className="absolute bottom-0 left-0 w-full h-2 bg-slate-700 z-10" />

                    {/* Container type label */}
                    <div className="absolute top-2.5 right-3 z-10">
                        <span className="text-[9px] font-mono font-bold text-slate-300">40&apos; HIGH CUBE</span>
                    </div>

                    {/* Product blocks — scaled to container capacity */}
                    <div className="absolute inset-0 p-3 pb-3 pt-5 flex items-end gap-[3px]">
                        {items.length > 0 ? (
                            <>
                                {items.slice(0, 8).map((item) => (
                                    <ProductBlock
                                        key={item.id}
                                        item={item}
                                        containerCapacity={containerCapacity}
                                    />
                                ))}
                                {/* Free space — only show if there's room */}
                                {occupancy < 95 && (
                                    <div className="flex-1 h-full border-2 border-dashed border-slate-200 rounded-sm flex flex-col items-center justify-center bg-slate-50/50 hover:bg-slate-100 transition-colors min-w-[40px]">
                                        <Package className="text-slate-200 mb-0.5" size={18} />
                                        <span className="text-slate-400 text-[9px] font-semibold">Livre</span>
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="flex-1 h-full flex items-center justify-center text-slate-300 font-bold text-sm">
                                Contêiner vazio
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
