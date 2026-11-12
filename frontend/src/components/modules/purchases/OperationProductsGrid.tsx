'use client';

import React from 'react';
import { PurchaseOrder, PurchaseItem, ImportOperation } from '@/api/purchase';
import { MoreHorizontal, Edit2, Trash2, Package, FileText, Lock } from 'lucide-react';
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';

interface Props {
    operation: ImportOperation;
    selectedContainer: PurchaseOrder | null;
    onAddProductClick?: () => void;
    onEditProductClick?: (item: PurchaseItem) => void;
    onDetailProductClick?: (item: PurchaseItem) => void;
    onDeleteProductClick?: (productName: string) => void;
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

export function OperationProductsGrid({ operation, selectedContainer, onAddProductClick, onEditProductClick, onDetailProductClick, onDeleteProductClick }: Props) {
    const purchaseConfigs = usePurchaseConfigs();
    const isDefinitiveMode = operation.calculation_mode === 'preco_definitivo';
    
    // Determine which items to show
    let itemsToShow: PurchaseItem[] = [];
    if (selectedContainer && selectedContainer.id !== -1) {
        itemsToShow = selectedContainer.items || [];
    } else {
        const containers = operation.containers || [];
        itemsToShow = [...(operation.items || []), ...containers.flatMap(c => c.items || [])];
    }

    // Aggregate items by name
    const grouped = new Map<string, PurchaseItem>();
    itemsToShow.forEach(item => {
        const displayName = getItemDisplayName(item);
        if (!grouped.has(displayName)) {
            const clone = JSON.parse(JSON.stringify(item));
            clone.product_name = displayName;
            grouped.set(displayName, clone);
        } else {
            const g = grouped.get(displayName)!;
            g.quantity = (g.quantity || 0) + (item.quantity || 0);
            g.total_fob = (g.total_fob || 0) + (item.total_fob || 0);
            g.total_cbm = (g.total_cbm || 0) + (item.total_cbm || 0);
            if (!g.photo_url && item.photo_url) {
                g.photo_url = item.photo_url;
            }
        }
    });

    const aggregatedItems = Array.from(grouped.values());

    const CONTAINER_CAPACITY: Record<string, number> = {
        "20'": purchaseConfigs.cbm_20dry,
        "40'": purchaseConfigs.cbm_40std,
        "40' HC": purchaseConfigs.cbm_40hc,
        "40' NOR": purchaseConfigs.cbm_40nor,
        "20' Reefer": purchaseConfigs.cbm_20reefer,
        "40' Reefer": purchaseConfigs.cbm_40reefer,
    };
    const containerCapacity = CONTAINER_CAPACITY["40' HC"];

    if (aggregatedItems.length === 0) {
        return (
            <section className="flex flex-col gap-4">
                <h3 className="font-mono text-[10px] font-semibold text-muted-foreground uppercase tracking-widest px-1">
                    {selectedContainer && selectedContainer.id !== -1 ? `PRODUTOS DO ${selectedContainer.name}` : 'PRODUTOS (VISÃO GERAL)'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 w-full mt-4">
                    {onAddProductClick && !isDefinitiveMode ? (
                        <div 
                            onClick={onAddProductClick}
                            className="card-surface-elevated bg-muted/40 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl p-5 flex flex-col items-center justify-center gap-2 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-muted/70 transition-colors cursor-pointer min-h-[140px] text-muted-foreground hover:text-foreground"
                        >
                            <span className="text-2xl font-light mb-1">+</span>
                            <span className="text-sm font-medium">Adicionar Produto</span>
                        </div>
                    ) : (
                        <div className="card-surface-elevated col-span-full bg-card rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
                            {isDefinitiveMode ? 'Carga consolidada no modo Preço Definitivo.' : 'Nenhum produto encontrado.'}
                        </div>
                    )}
                </div>
            </section>
        );
    }

    return (
        <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <h3 className="font-mono text-[10px] font-semibold text-muted-foreground uppercase tracking-widest px-1">
                    {selectedContainer && selectedContainer.id !== -1 ? `PRODUTOS DO ${selectedContainer.name}` : 'PRODUTOS (VISÃO GERAL)'}
                </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                {aggregatedItems.map((item, index) => {
                    const totalFob = item.total_fob || ((item.quantity || 0) * (item.unit_fob || 0)) || 0;
                    const volume = item.total_cbm || 0;
                    const ocupacao = volume > 0 ? (volume / containerCapacity) * 100 : 0;
                    
                    return (
                        <div key={index} className="card-surface-elevated bg-card border border-border rounded-xl p-5 flex flex-col gap-3 hover:border-zinc-300 dark:hover:border-zinc-700 transition-all relative overflow-hidden group">
                            {/* Product Image Full Background Effect */}
                            {item.photo_url && (
                                <div className="absolute right-0 top-0 bottom-0 w-2/3 pointer-events-none overflow-hidden flex items-center justify-end z-0">
                                    <img 
                                        src={item.photo_url} 
                                        alt="" 
                                        className="h-full w-full object-cover object-right opacity-35 dark:opacity-20 group-hover:opacity-55 dark:group-hover:opacity-30 group-hover:scale-105 transition-all duration-300 filter mix-blend-multiply dark:mix-blend-normal" 
                                        style={{
                                            maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 30%, rgba(0,0,0,1) 100%)',
                                            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.6) 30%, rgba(0,0,0,1) 100%)'
                                        }}
                                    />
                                </div>
                            )}

                            {/* Header: Title + Actions */}
                            <div className="flex items-start justify-between gap-3 relative z-10">
                                <h4 className="text-base font-semibold tracking-tight text-foreground leading-tight line-clamp-2 flex-1" title={item.product_name || 'Produto'}>
                                    {item.product_name || 'Produto'}
                                </h4>
                                <DropdownMenu>
                                    <DropdownMenuTrigger className="text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted data-[state=open]:text-foreground p-1.5 rounded-lg transition-colors -mt-1 -mr-1 cursor-pointer">
                                        <MoreHorizontal className="w-4 h-4" />
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem onClick={() => onDetailProductClick && onDetailProductClick(item)}>
                                            <FileText className="size-4" />
                                            <span>Detalhamento</span>
                                        </DropdownMenuItem>
                                        {!isDefinitiveMode ? (
                                            <>
                                                <DropdownMenuItem onClick={() => onEditProductClick && onEditProductClick(item)}>
                                                    <Edit2 className="size-4" />
                                                    <span>Editar</span>
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem 
                                                    variant="destructive"
                                                    onClick={() => onDeleteProductClick && onDeleteProductClick(item.product_name!)}
                                                >
                                                    <Trash2 className="size-4" />
                                                    <span>Excluir</span>
                                                </DropdownMenuItem>
                                            </>
                                        ) : (
                                            <>
                                                <DropdownMenuSeparator />
                                                <div className="px-2 py-1.5 text-[10px] text-muted-foreground flex items-center gap-1.5 bg-muted rounded">
                                                    <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
                                                    <span>Edição bloqueada no Preço Definitivo</span>
                                                </div>
                                            </>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            {/* Middle Row: Unidades - Volume - Ocupação */}
                            <div className="grid grid-cols-3 gap-4 items-center pt-1 relative z-10">
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Unidades</span>
                                    <span className="text-xs font-bold text-foreground">{item.quantity || 0} un</span>
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Volume</span>
                                    <span className="text-xs font-bold text-foreground">{volume.toFixed(2)} m³</span>
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Ocupação</span>
                                    <span className="text-xs font-bold text-foreground">{ocupacao.toFixed(0)}%</span>
                                </div>
                            </div>

                            {/* Bottom Row: MC % sem Difal - Preço Fob */}
                            <div className="grid grid-cols-3 gap-4 items-start pt-3 border-t border-border relative z-10">
                                <div className="col-span-2 flex flex-col min-w-0">
                                    <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">MC % sem Difal</span>
                                    <div className="text-xs text-foreground">
                                        {item.variants && item.variants.length > 0 ? (
                                            <div className="flex items-center gap-1.5 flex-wrap text-xs font-bold text-foreground">
                                                {[...item.variants].sort((a, b) => (a.voltage || '').localeCompare(b.voltage || '')).map((v, i) => (
                                                    <React.Fragment key={i}>
                                                        <span className="font-mono text-muted-foreground text-[10px]">{v.voltage || 'Std'}:</span>
                                                        <span className="text-emerald-700 dark:text-emerald-400">
                                                            {v.margin_no_difal_percent !== undefined ? `${(v.margin_no_difal_percent * 100).toFixed(2)}%` : '-'}
                                                        </span>
                                                        {i < item.variants!.length - 1 && <span className="text-border">|</span>}
                                                    </React.Fragment>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                                <span>{item.mc_cbm_sem_difal_percent !== undefined ? `${(item.mc_cbm_sem_difal_percent * 100).toFixed(2)}%` : '-'}</span>
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="col-span-1 flex flex-col">
                                    <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Preço Fob</span>
                                    <span className="text-xs font-bold text-foreground">${totalFob.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                </div>
                            </div>
                        </div>
                    );
                })}
                {onAddProductClick && !isDefinitiveMode && (
                    <div 
                        onClick={onAddProductClick}
                        className="card-surface-elevated bg-muted/40 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl p-5 flex flex-col items-center justify-center gap-2 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-muted/70 transition-colors cursor-pointer min-h-[140px] text-muted-foreground hover:text-foreground"
                    >
                        <span className="text-2xl font-light mb-1">+</span>
                        <span className="text-sm font-medium">Adicionar Produto</span>
                    </div>
                )}
            </div>
        </section>
    );
}
