"use client"

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PurchaseOrder } from '@/api/purchase';
import {
    Handshake,
    Factory,
    Truck,
    Ship,
    ShieldCheck,
    PackageCheck,
    ArrowRight,
    Package,
    Calendar,
    Container,
    Building2
} from 'lucide-react';
import { useRouter } from 'next/navigation';

interface ContainerCardProps {
    container: PurchaseOrder;
}

const PHASE_CONFIG: Record<string, {
    label: string;
    icon: React.ElementType;
    image?: string;
    color: string;
    bgColor: string;
    borderColor: string;
}> = {
    negociacao: {
        label: 'Negociação',
        icon: Handshake,
        image: '/images/phases/negociacao.png',
        color: 'text-purple-600',
        bgColor: 'bg-purple-50',
        borderColor: 'border-purple-200'
    },
    fabricacao: {
        label: 'Fabricação',
        icon: Factory,
        image: '/images/phases/fabricacao.png',
        color: 'text-amber-600',
        bgColor: 'bg-amber-50',
        borderColor: 'border-amber-200'
    },
    estufagem: {
        label: 'Estufagem',
        icon: Truck,
        image: '/images/phases/estufagem.png',
        color: 'text-orange-600',
        bgColor: 'bg-orange-50',
        borderColor: 'border-orange-200'
    },
    embarcado: {
        label: 'Embarcado',
        icon: Ship,
        image: '/images/phases/embarcado.png',
        color: 'text-cyan-600',
        bgColor: 'bg-cyan-50',
        borderColor: 'border-cyan-200'
    },
    transporte: {
        label: 'Transporte',
        icon: Truck,
        image: '/images/phases/transporte.png',
        color: 'text-blue-600',
        bgColor: 'bg-blue-50',
        borderColor: 'border-blue-200'
    },
    aduana: {
        label: 'Aduana',
        icon: ShieldCheck,
        image: '/images/phases/aduana.png',
        color: 'text-red-600',
        bgColor: 'bg-red-50',
        borderColor: 'border-red-200'
    },
    entregue: {
        label: 'Entregue',
        icon: PackageCheck,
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
    icon: Icon, 
    color
}: { 
    image?: string; 
    alt: string; 
    icon: React.ElementType; 
    color: string;
}) {
    const [hasError, setHasError] = React.useState(false);
    
    if (!image || hasError) {
        return (
            <Icon
                size={80}
                strokeWidth={1.2}
                className={`${color} transition-colors relative z-10`}
            />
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

export function ContainerCard({ container }: ContainerCardProps) {
    const router = useRouter();
    
    const phaseKey = container.status?.toLowerCase() || 'negociacao';
    const config = PHASE_CONFIG[phaseKey] || PHASE_CONFIG.negociacao;
    const PhaseIcon = config.icon;
    
    // Metrics
    const itemCount = container.items?.length || 0;
    const totalQuantity = container.items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;
    const totalValue = container.final_total_cost || container.total_cif || 0;
    const createdDate = new Date(container.created_at).toLocaleDateString('pt-BR');
    
    // Operation name
    const operationName = container.operation?.name || 'Sem operação';

    return (
        <Card
            className="group relative overflow-hidden border border-slate-200 bg-white hover:border-blue-300 hover:shadow-lg transition-all duration-300 cursor-pointer"
            onClick={() => router.push(`/purchases/planning?orderId=${container.id}`)}
        >
            <div className="flex flex-col sm:flex-row h-full">
                {/* LEFT: Phase Icon/Image */}
                <div className={`sm:w-56 ${config.image ? 'bg-white' : config.bgColor} flex flex-col items-center justify-center border-b sm:border-b-0 sm:border-r ${config.image ? 'border-transparent' : config.borderColor} transition-colors overflow-hidden relative h-[160px] sm:h-[160px]`}>
                    <div className="relative w-full h-full flex items-center justify-center p-2 max-h-[150px]">
                        <PhaseImage
                            image={config.image}
                            alt={config.label}
                            icon={PhaseIcon}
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
                                className={`${config.color} ${config.bgColor} ${config.borderColor} px-2 py-0.5 text-xs flex items-center gap-1`}
                            >
                                <PhaseIcon className="w-3 h-3" />
                                {config.label}
                            </Badge>
                            <span className="text-xs text-slate-400 font-medium">
                                #{container.id}
                            </span>
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700 transition-colors mb-1">
                            {container.name}
                        </h3>
                        
                        <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                            <Building2 className="w-3.5 h-3.5" />
                            <span className="truncate text-sm">{operationName}</span>
                        </div>
                        
                        {container.supplier && (
                            <p className="text-xs text-slate-500 line-clamp-1">
                                Fornecedor: {container.supplier}
                            </p>
                        )}
                    </div>

                    {/* Metrics Row */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                        <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-slate-700 font-medium">{createdDate}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Container className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-slate-700 font-medium">
                                {container.status === 'entregue' ? 'Entregue' : 'Container'}
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-slate-700 font-medium">
                                {itemCount} itens · {totalQuantity} un
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-slate-700 font-medium truncate">
                                {container.supplier || 'Sem fornecedor'}
                            </span>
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
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-md hover:shadow-lg group/btn text-sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/purchases/planning?orderId=${container.id}`);
                        }}
                    >
                        Ver Detalhes
                        <ArrowRight className="w-4 h-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                    </Button>
                </div>
            </div>
        </Card>
    );
}

export { PHASE_CONFIG };
