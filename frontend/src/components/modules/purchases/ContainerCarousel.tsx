'use client';

import { useState } from 'react';
import { PurchaseOrder, deleteOrder } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Package, Box, DollarSign, Plus, MoreVertical, Edit2, Trash2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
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
    containers: PurchaseOrder[];
    selectedId: number | null;
    onSelect: (container: PurchaseOrder) => void;
    onAddContainer?: () => void;
    onEditContainer?: (container: PurchaseOrder) => void;
    onDataChanged?: (silent?: boolean) => void;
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

export function ContainerCarousel({ containers, selectedId, onSelect, onAddContainer, onEditContainer, onDataChanged }: Props) {
    const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
    const [containerToDelete, setContainerToDelete] = useState<PurchaseOrder | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleDeleteClick = (container: PurchaseOrder, e: React.MouseEvent) => {
        e.stopPropagation();
        setMenuOpenId(null);
        setContainerToDelete(container);
        setIsDeleteDialogOpen(true);
    };

    const confirmDelete = async () => {
        if (!containerToDelete) return;

        // Capture reference before clearing state
        const deletingId = containerToDelete.id;
        const deletingName = containerToDelete.name;

        // Optimistic: close dialog instantly
        setIsDeleteDialogOpen(false);
        setContainerToDelete(null);
        toast.success(`Contêiner "${deletingName}" excluído!`);

        // Fire backend delete + refetch in background
        deleteOrder(deletingId)
            .then(() => onDataChanged?.(true))
            .catch((error) => {
                console.error(error);
                toast.error('Erro ao excluir contêiner. Recarregando dados...');
                onDataChanged?.(true);
            });
    };

    const handleEdit = (container: PurchaseOrder, e: React.MouseEvent) => {
        e.stopPropagation();
        setMenuOpenId(null);
        onEditContainer?.(container);
    };

    if (containers.length === 0) {
        return (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 text-center">
                <Box className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="text-sm text-slate-400 font-medium mb-3">Nenhum contêiner vinculado</p>
                {onAddContainer && (
                    <button
                        onClick={onAddContainer}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-blue-300 text-blue-600 text-sm font-semibold hover:bg-blue-50 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        Adicionar Contêiner
                    </button>
                )}
            </div>
        );
    }

    return (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 px-1">
                Contêineres da Operação ({containers.length})
            </h3>

            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-200">
                {containers.map((c) => {
                    const isActive = c.id === selectedId;
                    const itemCount = c.items?.length || 0;
                    const totalCbm = c.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
                    const totalWeight = c.items?.reduce((acc, i) => acc + (i.total_gross_weight || 0), 0) || 0;
                    const statusColor = STATUS_COLORS[c.status] || STATUS_COLORS.draft;
                    const statusLabel = STATUS_LABELS[c.status] || c.status;

                    return (
                        <div key={c.id} className="relative flex-shrink-0">
                            <button
                                onClick={() => onSelect(c)}
                                className={cn(
                                    'w-[220px] rounded-xl border-2 p-4 text-left transition-all duration-200 hover:shadow-md',
                                    isActive
                                        ? 'border-blue-500 bg-blue-50/30 shadow-md shadow-blue-100'
                                        : 'border-slate-100 bg-white hover:border-slate-200'
                                )}
                            >
                                {/* Container icon + name */}
                                <div className="flex items-center gap-3 mb-3">
                                    <div className={cn(
                                        'w-10 h-7 rounded-md border-2 flex items-center justify-center',
                                        isActive ? 'border-blue-400 bg-blue-100' : 'border-slate-200 bg-slate-50'
                                    )}>
                                        {c.id === -1 ? (
                                            <Package className={cn("w-4 h-4", isActive ? "text-blue-500" : "text-slate-400")} />
                                        ) : (
                                            <svg viewBox="0 0 24 16" className={cn("w-5 h-3", isActive ? "text-blue-500" : "text-slate-400")}>
                                                <rect x="1" y="1" width="22" height="14" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
                                                <line x1="6" y1="1" x2="6" y2="15" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
                                                <line x1="11" y1="1" x2="11" y2="15" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
                                                <line x1="16" y1="1" x2="16" y2="15" stroke="currentColor" strokeWidth="0.5" opacity="0.4" />
                                            </svg>
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className={cn(
                                            "text-sm font-bold truncate",
                                            isActive ? "text-blue-700" : "text-slate-700"
                                        )}>
                                            {c.name}
                                        </p>
                                        <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded-full", statusColor)}>
                                            {statusLabel}
                                        </span>
                                    </div>
                                </div>

                                {/* Mini stats */}
                                <div className="flex items-center gap-4 text-[11px] text-slate-500">
                                    <span className="flex items-center gap-1">
                                        <Package className="w-3 h-3" /> {itemCount}
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <Box className="w-3 h-3" /> {totalCbm.toFixed(1)} m³
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <DollarSign className="w-3 h-3" /> {c.total_products_value ? (c.total_products_value / 1000).toFixed(1) + 'k' : '0.0k'}
                                    </span>
                                </div>
                            </button>

                            {/* Three-dot menu - hidden for synthetic summary container */}
                            {c.id !== -1 && (
                                <div className="absolute top-2 right-2">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setMenuOpenId(menuOpenId === c.id ? null : c.id);
                                        }}
                                        className="w-6 h-6 rounded-md flex items-center justify-center text-slate-300 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                                    >
                                        <MoreVertical className="w-3.5 h-3.5" />
                                    </button>

                                    {menuOpenId === c.id && (
                                        <div className="absolute top-7 right-0 z-50 bg-white rounded-lg border border-slate-200 shadow-lg py-1 w-36">
                                            <button
                                                onClick={(e) => handleEdit(c, e)}
                                                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 transition-colors"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" />
                                                Editar
                                            </button>
                                            <button
                                                onClick={(e) => handleDeleteClick(c, e)}
                                                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                Excluir
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}

                {/* Add Container Button */}
                {onAddContainer && (
                    <button
                        onClick={onAddContainer}
                        className="flex-shrink-0 w-[140px] rounded-xl border-2 border-dashed border-slate-200 p-4 flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-blue-500 hover:border-blue-300 hover:bg-blue-50/30 transition-all duration-200"
                    >
                        <Plus className="w-5 h-5" />
                        <span className="text-xs font-semibold">Novo Contêiner</span>
                    </button>
                )}
            </div>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-[420px] border-slate-200 shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2.5 text-slate-900">
                            <div className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                                <Trash2 className="w-4 h-4 text-red-600" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Excluir Contêiner?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-slate-500 pt-2 leading-relaxed">
                            Você está prestes a excluir o contêiner <strong className="text-slate-900 font-bold">{containerToDelete?.name}</strong>. Esta ação removerá permanentemente todos os produtos vinculados a ele.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 mt-4">
                        <AlertDialogCancel className="rounded-lg border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold h-10 px-4">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                confirmDelete();
                            }}
                            className="bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold h-10 px-6 transition-colors shadow-md shadow-red-100"
                        >
                            Sim, Excluir
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
