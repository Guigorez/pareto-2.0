'use client';

import { PurchaseOrder } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Package, Weight, Box } from 'lucide-react';

interface Props {
    containers: PurchaseOrder[];
    selectedId: number | null;
    onSelect: (container: PurchaseOrder) => void;
}

const STATUS_COLORS: Record<string, string> = {
    draft: 'bg-slate-100 text-slate-500',
    planning: 'bg-blue-50 text-blue-600',
    negociacao: 'bg-amber-50 text-amber-600',
    fabricacao: 'bg-orange-50 text-orange-600',
    estufagem: 'bg-cyan-50 text-cyan-600',
    embarcado: 'bg-indigo-50 text-indigo-600',
    transporte: 'bg-sky-50 text-sky-600',
    aduana: 'bg-rose-50 text-rose-600',
    entregue: 'bg-emerald-50 text-emerald-600',
};

const STATUS_LABELS: Record<string, string> = {
    draft: 'Rascunho',
    planning: 'Planejamento',
    negociacao: 'Negociação',
    fabricacao: 'Fabricação',
    estufagem: 'Estufagem',
    embarcado: 'Embarcado',
    transporte: 'Em Trânsito',
    aduana: 'Aduana',
    entregue: 'Entregue',
};

export function ContainerTimelineList({ containers, selectedId, onSelect }: Props) {
    if (containers.length === 0) {
        return (
            <div className="flex items-center justify-center h-full text-slate-400">
                <p className="text-sm">Nenhum contêiner</p>
            </div>
        );
    }

    return (
        <div className="space-y-1">
            {containers.map((c) => {
                const isActive = c.id === selectedId;
                const itemCount = c.items?.length || 0;
                const totalWeight = c.items?.reduce((acc, i) => acc + (i.total_gross_weight || 0), 0) || 0;
                const totalCbm = c.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
                const statusColor = STATUS_COLORS[c.status] || STATUS_COLORS.draft;
                const statusLabel = STATUS_LABELS[c.status] || c.status;

                return (
                    <button
                        key={c.id}
                        onClick={() => onSelect(c)}
                        className={cn(
                            'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all duration-150',
                            isActive
                                ? 'bg-blue-50 border border-blue-200'
                                : 'hover:bg-slate-50 border border-transparent'
                        )}
                    >
                        {/* Container mini icon */}
                        <div className={cn(
                            'w-8 h-5 rounded border flex items-center justify-center shrink-0',
                            isActive ? 'border-blue-400 bg-blue-100' : 'border-slate-200 bg-slate-50'
                        )}>
                            <svg viewBox="0 0 24 16" className={cn("w-4 h-2.5", isActive ? "text-blue-500" : "text-slate-400")}>
                                <rect x="1" y="1" width="22" height="14" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
                                <line x1="8" y1="1" x2="8" y2="15" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
                                <line x1="16" y1="1" x2="16" y2="15" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
                            </svg>
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                            <p className={cn(
                                "text-xs font-bold truncate",
                                isActive ? 'text-blue-700' : 'text-slate-700'
                            )}>
                                {c.name}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className={cn("text-[9px] font-semibold px-1.5 py-0.5 rounded-full", statusColor)}>
                                    {statusLabel}
                                </span>
                            </div>
                        </div>

                        {/* Stats */}
                        <div className="flex items-center gap-3 shrink-0 text-[10px] text-slate-400">
                            <span className="flex items-center gap-0.5">
                                <Package className="w-2.5 h-2.5" />
                                {itemCount}
                            </span>
                            <span className="flex items-center gap-0.5">
                                <Weight className="w-2.5 h-2.5" />
                                {totalWeight > 0 ? `${(totalWeight / 1000).toFixed(1)}t` : '—'}
                            </span>
                        </div>
                    </button>
                );
            })}
        </div>
    );
}
