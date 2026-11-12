'use client';

import { BareButton } from "@/components/ui/button"
import { useState } from 'react';
import { PurchaseOrder, PurchaseItem } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Package, Box, Weight, DollarSign, ChevronRight, X } from 'lucide-react';

interface Props {
    containers: PurchaseOrder[];
}

const PRODUCT_COLORS = [
    'bg-blue-400',
    'bg-emerald-400',
    'bg-amber-400',
    'bg-rose-400',
    'bg-cyan-400',
    'bg-indigo-400',
    'bg-purple-400',
    'bg-orange-400',
];

interface FlatProduct extends PurchaseItem {
    containerName: string;
}

export function ProductOverviewList({ containers }: Props) {
    const [selectedProduct, setSelectedProduct] = useState<FlatProduct | null>(null);

    // Flatten all products with their container info
    const allProducts: FlatProduct[] = [];
    containers.forEach(c => {
        c.items?.forEach(item => {
            allProducts.push({ ...item, containerName: c.name });
        });
    });

    if (allProducts.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-6">
                <Package className="w-8 h-8 mb-2 opacity-30" />
                <p className="text-xs font-medium">Nenhum produto</p>
            </div>
        );
    }

    // Detail panel
    if (selectedProduct) {
        return (
            <div className="space-y-3">
                <BareButton
                    onClick={() => setSelectedProduct(null)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                    <X className="w-3 h-3" />
                    Voltar
                </BareButton>

                <div>
                    <p className="text-sm font-bold text-foreground mb-0.5">{selectedProduct.product_name}</p>
                    <p className="text-[10px] text-muted-foreground font-mono">NCM {selectedProduct.ncm_code}</p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <div className="bg-muted/50 rounded-lg p-2.5">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">QTD</span>
                        <span className="text-sm font-bold text-foreground">{selectedProduct.quantity} un</span>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-2.5">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">FOB Unit</span>
                        <span className="text-sm font-bold text-foreground">${(selectedProduct.unit_fob || 0).toFixed(2)}</span>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-2.5">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">CBM Total</span>
                        <span className="text-sm font-bold text-foreground">{(selectedProduct.total_cbm || 0).toFixed(2)} m³</span>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-2.5">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">Peso</span>
                        <span className="text-sm font-bold text-foreground">
                            {(selectedProduct.total_gross_weight || 0) > 0
                                ? `${((selectedProduct.total_gross_weight || 0) / 1000).toFixed(1)}t`
                                : '—'}
                        </span>
                    </div>
                    <div className="bg-blue-50 dark:bg-blue-950/40 rounded-lg p-2.5 col-span-2">
                        <span className="text-[10px] font-semibold uppercase text-blue-500 dark:text-blue-400 block mb-0.5">FOB Total</span>
                        <span className="text-sm font-bold text-blue-700 dark:text-blue-300">
                            ${(selectedProduct.total_fob || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                    </div>
                </div>

                <div className="bg-muted/50 rounded-lg p-2.5">
                    <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">Contêiner</span>
                    <span className="text-xs font-semibold text-foreground/80">{selectedProduct.containerName}</span>
                </div>

                {selectedProduct.supplier && (
                    <div className="bg-muted/50 rounded-lg p-2.5">
                        <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">Fornecedor</span>
                        <span className="text-xs font-semibold text-foreground/80">{selectedProduct.supplier}</span>
                    </div>
                )}
            </div>
        );
    }

    // Product list
    return (
        <div className="space-y-1 max-h-[260px] overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-700">
            {allProducts.map((p, idx) => {
                const dotColor = PRODUCT_COLORS[(p.id || idx) % PRODUCT_COLORS.length];

                return (
                    <BareButton
                        key={`${p.id}-${idx}`}
                        onClick={() => setSelectedProduct(p)}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-muted/50 transition-colors group"
                    >
                        <div className={cn('w-2 h-2 rounded-full shrink-0', dotColor)} />
                        <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                                {p.product_name}
                            </p>
                            <p className="text-[10px] text-muted-foreground">{p.containerName}</p>
                        </div>
                        <div className="text-right shrink-0">
                            <p className="text-[10px] font-bold text-foreground/80">{p.quantity} un</p>
                            <p className="text-[10px] text-muted-foreground">
                                {(p.total_cbm || 0).toFixed(1)} m³
                            </p>
                        </div>
                        <ChevronRight className="w-3 h-3 text-muted-foreground/50 group-hover:text-foreground transition-colors shrink-0" />
                    </BareButton>
                );
            })}
        </div>
    );
}
