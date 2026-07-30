'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { OperationOverview } from '@/components/modules/purchases/OperationOverview';
import OperationDetail from '@/components/modules/purchases/OperationDetail';
import ContainerLoadPlanning from '@/components/modules/purchases/ContainerLoadPlanning';

function PlanningContent() {
    const searchParams = useSearchParams();
    const operationId = searchParams.get('operationId');
    const orderId = searchParams.get('orderId');
    const tab = searchParams.get('tab') || 'overview';

    // If we have an orderId, we are planning a specific container
    if (orderId) {
        return <ContainerLoadPlanning />;
    }

    if (!operationId) {
        return (
            <div className="text-center py-20 text-slate-400">
                Selecione uma operação para visualizar.
            </div>
        );
    }

    // Route based on active tab
    switch (tab) {
        case 'premissas':
            return <OperationDetail operationId={Number(operationId)} initialTab="premissas" />;
        case 'financeiro':
            return <OperationDetail operationId={Number(operationId)} initialTab="financeiro" />;
        case 'preco-definitivo':
            return <OperationDetail operationId={Number(operationId)} initialTab="preco-definitivo" />;
        case 'arquivos':
            return <OperationDetail operationId={Number(operationId)} initialTab="arquivos" />;
        case 'notas':
            return <OperationDetail operationId={Number(operationId)} initialTab="notas" />;
        case 'overview':
        default:
            return <OperationOverview operationId={Number(operationId)} />;
    }
}

export default function PlanningPage() {
    return (
        <div className="container mx-auto py-6 min-h-screen">
            <Suspense
                fallback={
                    <div className="flex items-center justify-center min-h-[400px]">
                        <div className="flex flex-col items-center gap-3">
                            <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                            <span className="text-sm font-semibold text-white/90 drop-shadow-md">Loading...</span>
                        </div>
                    </div>
                }
            >
                <PlanningContent />
            </Suspense>
        </div>
    );
}
