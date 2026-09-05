'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import TaxesManager from '@/components/modules/purchases/TaxesManager';
import { PageShell, PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';

/**
 * ImportTaxesPage
 * 
 * Production page for managing import taxes (NCMs and SISCOMEX).
 * Modernized with a unified "Split Panel" layout.
 */
export default function ImportTaxesPage() {
    const router = useRouter();

    return (
        <PageShell className="space-y-5 sm:space-y-6">
            <PageHeader
                title="Impostos & Compliance"
                subtitle="Parâmetros tributários, regras de NCM e escala SISCOMEX."
                actions={
                    <Button
                        type="button"
                        variant="outline"
                        size="action"
                        onClick={() => router.push('/compras')}
                    >
                        <ChevronLeft />
                        Voltar para importação
                    </Button>
                }
            />
            <TaxesManager />
        </PageShell>
    );
}
