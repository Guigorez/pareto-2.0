'use client'

import { PurchasesExplorer } from '@/components/modules/purchases/PurchasesExplorer';
import { useQuery } from '@tanstack/react-query';
import { getOperations } from '@/api/purchase';

export default function PurchasesPage() {
    const { data: operations, isLoading, refetch } = useQuery({
        queryKey: ['import-operations'],
        queryFn: () => getOperations()
    });

    return (
        <div className="container mx-auto py-6 min-h-screen">
            <PurchasesExplorer 
                operations={operations} 
                isLoading={isLoading} 
                onRefresh={refetch}
            />
        </div>
    );
}
