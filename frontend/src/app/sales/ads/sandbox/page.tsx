'use client'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Variant1Split } from '@/components/modules/sales/sandbox/Variant1Split'
import { Variant2Drawer } from '@/components/modules/sales/sandbox/Variant2Drawer'
import { Variant3Accordion } from '@/components/modules/sales/sandbox/Variant3Accordion'
import { Variant4Cards } from '@/components/modules/sales/sandbox/Variant4Cards'
import { Variant5Dense } from '@/components/modules/sales/sandbox/Variant5Dense'

export default function AdsSandboxPage() {
    return (
        <div className="min-h-screen bg-[#f8fafc] font-sans text-[#171717] selection:bg-[#f2f2f2]">
            <main className="mx-auto max-w-[1600px] px-6 py-12 space-y-8">
                <div className="space-y-2">
                    <h1 className="text-3xl font-bold tracking-tight text-[#171717]">
                        Sandbox: Reformulação da Mesa de Ads
                    </h1>
                    <p className="text-[#666666]">
                        Explore as 5 sugestões visuais para a interação diária de orçamentos.
                    </p>
                </div>

                <Tabs defaultValue="v1" className="w-full">
                    <div className="flex items-center justify-between mb-6">
                        <TabsList className="bg-white border shadow-sm h-10">
                            <TabsTrigger value="v1">1. Split View (Lateral)</TabsTrigger>
                            <TabsTrigger value="v2">2. Drawer (Lateral)</TabsTrigger>
                            <TabsTrigger value="v3">3. Accordion (Vertical)</TabsTrigger>
                            <TabsTrigger value="v4">4. Cards (Vertical)</TabsTrigger>
                            <TabsTrigger value="v5">5. Ultra-Denso (Vertical)</TabsTrigger>
                        </TabsList>
                    </div>

                    <div className="bg-white rounded-[24px] shadow-sm border border-slate-200 p-6 min-h-[600px]">
                        <TabsContent value="v1" className="mt-0 outline-none">
                            <Variant1Split />
                        </TabsContent>
                        <TabsContent value="v2" className="mt-0 outline-none">
                            <Variant2Drawer />
                        </TabsContent>
                        <TabsContent value="v3" className="mt-0 outline-none">
                            <Variant3Accordion />
                        </TabsContent>
                        <TabsContent value="v4" className="mt-0 outline-none">
                            <Variant4Cards />
                        </TabsContent>
                        <TabsContent value="v5" className="mt-0 outline-none">
                            <Variant5Dense />
                        </TabsContent>
                    </div>
                </Tabs>
            </main>
        </div>
    )
}
