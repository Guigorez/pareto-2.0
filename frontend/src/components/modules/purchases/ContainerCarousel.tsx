'use client';

import { BareButton } from "@/components/ui/button"
import { useState } from 'react';
import { PurchaseOrder, deleteOrder } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Package, Box, DollarSign, Plus, MoreVertical, Edit2, Trash2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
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
    capacity?: number;
}

const STATUS_COLORS: Record<string, string> = {
    draft: 'bg-muted text-muted-foreground',
    planning: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400',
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

export function ContainerCarousel({ containers, selectedId, onSelect, onAddContainer, onEditContainer, onDataChanged, capacity = 68 }: Props) {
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
            <div className="card-surface-elevated bg-card rounded-2xl border border-dashed border-border p-8 text-center">
                <Box className="w-8 h-8 mx-auto text-muted-foreground/50 mb-2" />
                <p className="text-sm text-muted-foreground font-medium mb-3">Nenhum contêiner vinculado</p>
                {onAddContainer && (
                    <BareButton
                        onClick={onAddContainer}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-400 text-sm font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        Adicionar Contêiner
                    </BareButton>
                )}
            </div>
        );
    }

    return (
        <div className="card-surface-elevated bg-card rounded-2xl border border-border p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4 px-1">
                Contêineres da Operação ({containers.length})
            </h3>

            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-700">
                {containers.map((c) => {
                    const isActive = c.id === selectedId;
                    const itemCount = c.items?.length || 0;
                    const totalCbm = c.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
                    const totalWeight = c.items?.reduce((acc, i) => acc + (i.total_gross_weight || 0), 0) || 0;
                    const statusColor = STATUS_COLORS[c.status] || STATUS_COLORS.draft;
                    const statusLabel = STATUS_LABELS[c.status] || c.status;

                    return (
                        <div key={c.id} className="relative flex-shrink-0">
                            <BareButton
                                onClick={() => onSelect(c)}
                                className={cn(
                                    'w-[280px] rounded-xl border p-5 text-left transition-all duration-200 cursor-pointer',
                                    isActive
                                        ? 'border-blue-500/40 bg-card ring-1 ring-blue-500/15'
                                        : 'border-border bg-card hover:border-zinc-300 dark:hover:border-zinc-700'
                                )}
                            >
                                {/* Container icon + name */}
                                <div className="flex items-center gap-3 mb-4">

                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-bold truncate text-foreground">
                                            {c.name}
                                        </p>
                                        <Badge variant="secondary" size="xs" className="mt-1 font-mono uppercase tracking-wider">
                                            {statusLabel}
                                        </Badge>
                                    </div>
                                </div>

                                {/* Mini stats / Occupancy */}
                                <div className="mt-2">
                                    <div className="flex justify-between items-center mb-1.5">
                                        <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider">Ocupação Média</span>
                                        <Badge variant="info" size="xs">
                                            {Math.round((totalCbm / (c.id === -1 ? capacity * Math.max(1, containers.length - 1) : capacity)) * 100)}%
                                        </Badge>
                                    </div>
                                    <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden">
                                        <div className="bg-sky-500 h-full rounded-full" style={{width: `${Math.min((totalCbm / (c.id === -1 ? capacity * Math.max(1, containers.length - 1) : capacity)) * 100, 100)}%`}}></div>
                                    </div>
                                    <div className="flex gap-4 text-xs text-muted-foreground mt-4 pt-4 border-t border-border">
                                        <span className="flex items-center gap-1.5"><Box className="w-4 h-4 text-muted-foreground/70" /> {itemCount}</span>
                                        <span className="flex items-center gap-1.5"><Package className="w-4 h-4 text-muted-foreground/70" /> {totalCbm.toFixed(1)} m³</span>
                                        <span className="flex items-center gap-1.5"><DollarSign className="w-4 h-4 text-muted-foreground/70" /> {c.total_products_value ? (c.total_products_value / 1000).toFixed(1) + 'k' : '0.0k'}</span>
                                    </div>
                                </div>
                            </BareButton>

                            {/* Three-dot menu - hidden for synthetic summary container */}
                            {c.id !== -1 && (
                                <div className="absolute top-2 right-2">
                                    <BareButton
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setMenuOpenId(menuOpenId === c.id ? null : c.id);
                                        }}
                                        className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors"
                                    >
                                        <MoreVertical className="w-3.5 h-3.5" />
                                    </BareButton>

                                    {menuOpenId === c.id && (
                                        <div className="absolute top-7 right-0 z-50 bg-popover rounded-lg border border-border shadow-lg py-1 w-36">
                                            <BareButton
                                                onClick={(e) => handleEdit(c, e)}
                                                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-popover-foreground hover:bg-muted transition-colors"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" />
                                                Editar
                                            </BareButton>
                                            <BareButton
                                                onClick={(e) => handleDeleteClick(c, e)}
                                                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                Excluir
                                            </BareButton>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}

            </div>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="sm:max-w-md border-border shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2.5 text-foreground">
                            <div className="w-8 h-8 rounded-full bg-red-50 dark:bg-red-950/40 flex items-center justify-center shrink-0">
                                <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                            </div>
                            <span className="text-lg font-bold tracking-tight">Excluir Contêiner?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-muted-foreground pt-2 leading-relaxed">
                            Você está prestes a excluir o contêiner <strong className="text-foreground font-bold">{containerToDelete?.name}</strong>. Esta ação removerá permanentemente todos os produtos vinculados a ele.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 mt-4">
                        <AlertDialogCancel className="rounded-lg border-border text-foreground/80 hover:bg-muted font-semibold h-9 px-4 text-xs">
                            Cancelar
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                confirmDelete();
                            }}
                            className="bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold h-9 px-4 text-xs transition-colors"
                        >
                            Sim, Excluir
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
