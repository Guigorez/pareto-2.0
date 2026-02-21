'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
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
        case 'containers':
            return <OperationDetail operationId={Number(operationId)} initialTab="containers" />;
        case 'financeiro':
            return (
                <div className="text-center py-20 text-slate-400">
                    <p className="text-lg font-medium">Financeiro</p>
                    <p className="text-sm mt-2">Em breve...</p>
                </div>
            );
        case 'arquivos':
            return (
                <div className="text-center py-20 text-slate-400">
                    <p className="text-lg font-medium">Arquivos</p>
                    <p className="text-sm mt-2">Em breve...</p>
                </div>
            );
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
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
                    </div>
                }
            >
                <PlanningContent />
            </Suspense>
        </div>
    );
}
