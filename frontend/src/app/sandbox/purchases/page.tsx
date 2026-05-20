"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProposalOne } from "@/components/modules/sandbox/purchases/ProposalOne"
import { ProposalTwo } from "@/components/modules/sandbox/purchases/ProposalTwo"
import { ProposalThree } from "@/components/modules/sandbox/purchases/ProposalThree"

export default function SandboxPurchasesPage() {
    return (
        <div className="min-h-screen" style={{ background: '#f5f5f5' }}>
            <div className="border-b" style={{ borderColor: '#e5e5e5', background: '#fff' }}>
                <div className="container mx-auto px-4 py-4">
                    <h1 className="text-lg font-bold tracking-tight" style={{ color: '#171717' }}>
                        Sandbox — Redesign Compras
                    </h1>
                    <p className="text-[13px]" style={{ color: '#888' }}>
                        3 propostas de design. Navegue pelas abas e escolha a direção.
                    </p>
                </div>
            </div>

            <div className="container mx-auto px-4 py-6">
                <Tabs defaultValue="proposal-1" className="w-full">
                    <TabsList className="grid w-full grid-cols-3 max-w-[700px] mb-8">
                        <TabsTrigger value="proposal-1">4. The Terminal</TabsTrigger>
                        <TabsTrigger value="proposal-2">5. The Command Deck ★</TabsTrigger>
                        <TabsTrigger value="proposal-3">6. The War Room</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="proposal-1" className="mt-0 outline-none">
                        <ProposalOne />
                    </TabsContent>
                    <TabsContent value="proposal-2" className="mt-0 outline-none">
                        <ProposalTwo />
                    </TabsContent>
                    <TabsContent value="proposal-3" className="mt-0 outline-none">
                        <ProposalThree />
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    )
}
