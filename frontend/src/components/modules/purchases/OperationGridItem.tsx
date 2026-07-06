"use client"

import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ImportOperation, PurchaseOrder, PurchaseItem } from '@/api/purchase';

interface ContainerCardProps {
    container: PurchaseOrder;
    onEdit?: (container: PurchaseOrder) => void;
    onDelete?: (container: PurchaseOrder) => void;
}

const PHASE_CONFIG: Record<string, {
    label: string;
    image?: string;
    color: string;
    bgColor: string;
    borderColor: string;
}> = {
    negociacao: {
        label: 'Negociação',
        image: '/images/phases/negociacao.png',
        color: 'text-purple-600',
        bgColor: 'bg-purple-50',
        borderColor: 'border-purple-200'
    },
    fabricacao: {
        label: 'Fabricação',
        image: '/images/phases/fabricacao.png',
        color: 'text-amber-600',
        bgColor: 'bg-amber-50',
        borderColor: 'border-amber-200'
    },
    estufagem: {
        label: 'Estufagem',
        image: '/images/phases/estufagem.png',
        color: 'text-orange-600',
        bgColor: 'bg-orange-50',
        borderColor: 'border-orange-200'
    },
    embarcado: {
        label: 'Embarcado',
        image: '/images/phases/embarcado.png',
        color: 'text-cyan-600',
        bgColor: 'bg-cyan-50',
        borderColor: 'border-cyan-200'
    },
    transporte: {
        label: 'Transporte',
        image: '/images/phases/transporte.png',
        color: 'text-blue-600',
        bgColor: 'bg-blue-50',
        borderColor: 'border-blue-200'
    },
    aduana: {
        label: 'Aduana',
        image: '/images/phases/aduana.png',
        color: 'text-red-600',
        bgColor: 'bg-red-50',
        borderColor: 'border-red-200'
    },
    entregue: {
        label: 'Entregue',
        image: '/images/phases/entregue.png',
        color: 'text-emerald-600',
        bgColor: 'bg-emerald-50',
        borderColor: 'border-emerald-200'
    }
};

// Component to handle image loading with fallback
function PhaseImage({
    image,
    alt,
    color
}: {
    image?: string;
    alt: string;
    color: string;
}) {
    const [hasError, setHasError] = React.useState(false);

    if (!image || hasError) {
        return (
            <div className={`w-20 h-20 rounded-full ${color.replace('text-', 'bg-').replace('600', '100')} flex items-center justify-center`}>
                <span className={`text-2xl font-bold ${color}`}>
                    {alt.charAt(0)}
                </span>
            </div>
        );
    }

    return (
        <img
            src={image}
            alt={alt}
            onError={() => setHasError(true)}
            className="w-full h-full object-cover relative z-10 drop-shadow-lg group-hover:scale-105 transition-transform duration-500"
        />
    );
}

export function OperationGridCard({ operation, onEdit, onDelete }: { operation: ImportOperation, onEdit?: (op: ImportOperation) => void, onDelete?: (op: ImportOperation) => void }) {
    const router = useRouter();

    const phaseKey = operation.status?.toLowerCase() || 'planning';
    // Fallback logic for operation statuses to match container phases visually
    let matchedKey = phaseKey;
    if (phaseKey === 'planning' || phaseKey === 'pending') matchedKey = 'negociacao';
    else if (phaseKey === 'in_transit') matchedKey = 'transporte';
    else if (phaseKey === 'customs') matchedKey = 'aduana';
    else if (phaseKey === 'completed') matchedKey = 'entregue';

    const config = PHASE_CONFIG[matchedKey] || PHASE_CONFIG.negociacao;

    // Metrics based on containers
    const containerCount = operation.containers?.length || 0;
    let itemCount = 0;
    let totalQuantity = 0;
    let totalValue = 0;

    operation.containers?.forEach((c: PurchaseOrder) => {
        itemCount += c.items?.length || 0;
        totalQuantity += c.items?.reduce((sum: number, item: PurchaseItem) => sum + (item.quantity || 0), 0) || 0;
        totalValue += c.final_total_cost || c.total_cif || 0;
    });

    const createdDate = new Date(operation.created_at).toLocaleDateString('pt-BR');

    // Suppliers
    const uniqueSuppliers = Array.from(new Set(operation.containers?.map((c: PurchaseOrder) => c.supplier).filter(Boolean)));
    const supplierText = uniqueSuppliers.length > 0 ? (uniqueSuppliers.length > 1 ? `${uniqueSuppliers.length} Fornecedores` : String(uniqueSuppliers[0])) : 'Sem fornecedor';

    return (
        <Card
            className="group relative overflow-hidden border border-slate-200 bg-white hover:border-blue-300 hover:shadow-lg transition-all duration-300 cursor-pointer"
            onClick={() => router.push(`/compras/planejamento?operationId=${operation.id}`)}
        >
            <div className="flex flex-col sm:flex-row h-full">
                {/* LEFT: Phase Icon/Image */}
                <div className={`sm:w-56 ${config.image ? 'bg-white' : config.bgColor} flex flex-col items-center justify-center border-b sm:border-b-0 sm:border-r ${config.image ? 'border-transparent' : config.borderColor} transition-colors overflow-hidden relative h-[160px] sm:h-[160px]`}>
                    <div className="relative w-full h-full flex items-center justify-center p-2 max-h-[150px]">
                        <PhaseImage
                            image={config.image}
                            alt={config.label}
                            color={config.color}
                        />
                    </div>
                    <span className={`absolute bottom-2 text-xs font-semibold uppercase tracking-wider ${config.color} bg-white/90 px-2 py-0.5 rounded-full shadow-sm`}>
                        {config.label}
                    </span>
                </div>

                {/* CENTER: Details */}
                <div className="flex-1 p-5 flex flex-col justify-between">
                    <div>
                        <div className="flex justify-between items-start mb-2">
                            <Badge
                                variant="outline"
                                className={`${config.color} ${config.bgColor} ${config.borderColor} px-2 py-0.5 text-[10px] font-bold uppercase tracking-tight`}
                            >
                                {config.label}
                            </Badge>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-400 font-medium">
                                    #{operation.id}
                                </span>
                                {(onEdit || onDelete) && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" className="h-8 w-8 p-0 text-slate-400 hover:text-slate-900 border border-transparent hover:border-slate-100">
                                                <span className="text-[10px] font-bold">...</span>
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            {onEdit && (
                                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit(operation); }}>
                                                    Editar
                                                </DropdownMenuItem>
                                            )}
                                            {onDelete && (
                                                <DropdownMenuItem
                                                    className="text-red-600 focus:text-red-600"
                                                    onClick={(e) => { e.stopPropagation(); onDelete(operation); }}
                                                >
                                                    Excluir
                                                </DropdownMenuItem>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700 transition-colors mb-1">
                            {operation.name}
                        </h3>

                        <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                            {operation.description && (
                                <span className="truncate text-sm">{operation.description}</span>
                            )}
                        </div>

                        {supplierText !== 'Sem fornecedor' && (
                            <p className="text-xs text-slate-500 line-clamp-1">
                                Fornecedor: {supplierText}
                            </p>
                        )}
                    </div>

                    {/* Metrics Row */}
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-4 pt-4 border-t border-slate-100 text-[11px] font-medium text-slate-500">
                        <div className="flex items-center gap-1">
                            <span className="text-slate-400">Data:</span>
                            <span className="text-slate-700">{createdDate}</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-slate-400">Lotes:</span>
                            <span className="text-slate-700">{containerCount}</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-slate-400">Items:</span>
                            <span className="text-slate-700">{itemCount}</span>
                        </div>
                    </div>
                </div>

                {/* RIGHT: Price & Action */}
                <div className="sm:w-56 p-5 bg-slate-50/50 flex flex-col justify-center items-end border-t sm:border-t-0 sm:border-l border-slate-100">
                    <div className="text-right mb-3">
                        <span className="block text-xs uppercase tracking-wide text-slate-500 font-semibold mb-1">
                            Valor Total
                        </span>
                        <span className="block text-xl font-bold text-slate-900">
                            {new Intl.NumberFormat('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                                maximumFractionDigits: 0
                            }).format(totalValue)}
                        </span>
                        <span className="text-xs text-emerald-600 font-medium">
                            CIF Final
                        </span>
                    </div>

                    <Button
                        className="w-full bg-[#171717] hover:bg-black text-white transition-all shadow-sm hover:shadow-md h-10 text-xs font-bold uppercase tracking-wider"
                        onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/compras/planejamento?operationId=${operation.id}`);
                        }}
                    >
                        Ver Detalhes
                    </Button>
                </div>
            </div>
        </Card>
    );
}

export { PHASE_CONFIG };
