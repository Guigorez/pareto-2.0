"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TaxesProposalA } from "@/components/modules/sandbox/taxes/TaxesProposalA"
import { TaxesProposalB } from "@/components/modules/sandbox/taxes/TaxesProposalB"
import { TaxesProposalC } from "@/components/modules/sandbox/taxes/TaxesProposalC"

export default function SandboxTaxesPage() {
    return (
        <div className="min-h-screen" style={{ background: '#f5f5f5' }}>
            <div className="border-b" style={{ borderColor: '#e5e5e5', background: '#fff' }}>
                <div className="container mx-auto px-4 py-4">
                    <h1 className="text-lg font-bold tracking-tight" style={{ color: '#171717' }}>
                        Sandbox — Redesign Impostos
                    </h1>
                    <p className="text-[13px]" style={{ color: '#888' }}>
                        3 propostas para a aba de Gerenciamento de Taxas. Navegue e escolha.
                    </p>
                </div>
            </div>

            <div className="container mx-auto px-4 py-6">
                <Tabs defaultValue="proposal-a" className="w-full">
                    <TabsList className="grid w-full grid-cols-3 max-w-[700px] mb-8">
                        <TabsTrigger value="proposal-a">A. Flat Grid</TabsTrigger>
                        <TabsTrigger value="proposal-b">B. Terminal Data</TabsTrigger>
                        <TabsTrigger value="proposal-c">C. Split Panel</TabsTrigger>
                    </TabsList>

                    <TabsContent value="proposal-a" className="mt-0 outline-none">
                        <TaxesProposalA />
                    </TabsContent>
                    <TabsContent value="proposal-b" className="mt-0 outline-none">
                        <TaxesProposalB />
                    </TabsContent>
                    <TabsContent value="proposal-c" className="mt-0 outline-none">
                        <TaxesProposalC />
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    )
}
