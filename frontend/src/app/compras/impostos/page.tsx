'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import TaxesManager from '@/components/modules/purchases/TaxesManager';

/**
 * ImportTaxesPage
 * 
 * Production page for managing import taxes (NCMs and SISCOMEX).
 * Modernized with a unified "Split Panel" layout.
 */
export default function ImportTaxesPage() {
    const router = useRouter();

    return (
        <div className="min-h-dvh bg-[#FDFDFD] p-3 font-sans text-slate-800 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:p-6">
            {/* Minimal Header */}
            <header className="flex flex-col mb-8 max-w-[1600px] mx-auto">
                <div
                    onClick={() => router.push('/compras')}
                    className="flex items-center gap-2 text-slate-400 text-[11px] font-bold uppercase tracking-widest mb-3 cursor-pointer hover:text-slate-900 transition-colors w-fit"
                >
                    <ChevronLeft size={14} />
                    <span>Voltar para Importação</span>
                </div>
                
                <div className="flex items-end justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                            Taxes & Compliance
                        </h1>
                        <p className="text-slate-500 text-[13px] mt-1 font-medium">
                            Configuração de parâmetros tributários, regras de NCM e escala SISCOMEX.
                        </p>
                    </div>
                </div>
            </header>

            <main className="max-w-[1600px] mx-auto">
                <TaxesManager />
            </main>
        </div>
    );
}
