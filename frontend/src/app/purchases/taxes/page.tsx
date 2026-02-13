'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Scale, FileText, Settings } from 'lucide-react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';

import NcmRulesTab from '@/components/modules/purchases/NcmRulesTab';
import SiscomexTab from '@/components/modules/purchases/SiscomexTab';

export default function ImportTaxesPage() {
    const router = useRouter();

    return (
        <div className="min-h-screen bg-slate-50 p-6 font-sans text-slate-800">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between mb-8">
                <div>
                    <div
                        onClick={() => router.push('/purchases')}
                        className="flex items-center gap-2 text-slate-400 text-sm mb-1 cursor-pointer hover:text-violet-600 transition-colors"
                    >
                        <ChevronLeft size={14} />
                        <span>Voltar para Importação</span>
                    </div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <Scale className="text-violet-600" />
                        Gerenciamento de Taxas
                    </h1>
                    <p className="text-slate-500 text-sm mt-1">Configure as taxas de importação, NCMs e parâmetros do Siscomex.</p>
                </div>
            </header>

            <Tabs defaultValue="ncms" className="space-y-6">
                <TabsList className="bg-white border border-slate-200 p-1">
                    <TabsTrigger value="ncms" className="data-[state=active]:bg-slate-100 data-[state=active]:text-slate-900 flex gap-2">
                        <FileText size={16} />
                        Regras NCM
                    </TabsTrigger>
                    <TabsTrigger value="siscomex" className="data-[state=active]:bg-slate-100 data-[state=active]:text-slate-900 flex gap-2">
                        <Settings size={16} />
                        Taxas SISCOMEX
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="ncms" className="mt-0">
                    <NcmRulesTab />
                </TabsContent>

                <TabsContent value="siscomex" className="mt-0">
                    <SiscomexTab />
                </TabsContent>
            </Tabs>
        </div>
    );
}
