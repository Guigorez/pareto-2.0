"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProposalOne } from "@/components/modules/sandbox/new-operation/ProposalOne"
import { ProposalTwo } from "@/components/modules/sandbox/new-operation/ProposalTwo"
import { ProposalThree } from "@/components/modules/sandbox/new-operation/ProposalThree"

export default function SandboxNewOperationPage() {
    return (
        <div className="min-h-screen" style={{ background: '#f8fafc' }}>
            <div className="border-b" style={{ borderColor: '#e2e8f0', background: '#fff' }}>
                <div className="container mx-auto px-4 py-4">
                    <h1 className="text-lg font-bold tracking-tight text-slate-900">
                        Sandbox — Card de Nova Operação
                    </h1>
                    <p className="text-[13px] text-slate-500 mt-1">
                        3 propostas de design alinhadas à estética Terminal. Navegue pelas abas e escolha a direção.
                    </p>
                </div>
            </div>

            <div className="container mx-auto px-4 py-12">
                <Tabs defaultValue="proposal-1" className="w-full flex flex-col items-center">
                    <TabsList className="grid w-full grid-cols-3 max-w-[700px] mb-12">
                        <TabsTrigger value="proposal-1">A. Inline Panel</TabsTrigger>
                        <TabsTrigger value="proposal-2">B. Dialog Native</TabsTrigger>
                        <TabsTrigger value="proposal-3">C. Sidebar Form</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="proposal-1" className="w-full mt-0 outline-none flex justify-center">
                        <ProposalOne />
                    </TabsContent>
                    <TabsContent value="proposal-2" className="w-full mt-0 outline-none flex justify-center">
                        <ProposalTwo />
                    </TabsContent>
                    <TabsContent value="proposal-3" className="w-full mt-0 outline-none flex justify-center">
                        <ProposalThree />
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    )
}
