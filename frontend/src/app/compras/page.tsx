'use client'

import { PurchasesExplorer } from '@/components/modules/purchases/PurchasesExplorer';
import { useQuery } from '@tanstack/react-query';
import { getOperations } from '@/api/purchase';
import { useUserContext } from '@/context/UserContext';

export default function PurchasesPage() {
    const { activeCompanySlug } = useUserContext();
    const { data: operations, isLoading, refetch } = useQuery({
        queryKey: ['import-operations', activeCompanySlug],
        queryFn: () => getOperations()
    });

    return (
        <PurchasesExplorer
            operations={operations || []}
            isLoading={isLoading}
            onRefresh={refetch}
        />
    );
}
