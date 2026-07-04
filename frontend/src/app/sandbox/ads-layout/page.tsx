'use client'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { 
    LayoutDashboard, 
    Sparkles, 
    Calendar, 
    ChevronDown,
    Megaphone,
    Search,
    MessageSquare,
    PanelRightClose
} from 'lucide-react'
import { cn } from '@/lib/utils'

// Componente Base Mockado para o Sandbox
const FakeDashboard = ({ 
    sidebar, 
    header, 
    children 
}: { 
    sidebar: React.ReactNode, 
    header: React.ReactNode, 
    children: React.ReactNode 
}) => (
    <div className="border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden shadow-sm flex h-[600px] w-full bg-white dark:bg-[#000000]">
        {sidebar}
        <div className="flex-1 flex flex-col min-w-0 bg-slate-50/50 dark:bg-white/[0.02]">
            {header}
            <main className="flex-1 overflow-auto p-6 relative">
                {children}
            </main>
        </div>
    </div>
)

const FakeSidebar = ({ variant = 0 }: { variant?: number }) => (
    <div className="w-56 border-r border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] p-4 flex flex-col gap-2 shrink-0">
        <div className="h-8 w-24 bg-slate-100 dark:bg-white/10 rounded-md mb-6" />
        <div className="flex items-center gap-3 px-2 py-2 text-sm text-slate-500">
            <LayoutDashboard className="h-4 w-4" /> Finanças
        </div>
        
        {variant === 1 ? (
            // Variant 1: Submenu
            <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between px-2 py-2 text-sm font-medium text-slate-900 bg-slate-100 rounded-md">
                    <div className="flex items-center gap-3">
                        <Megaphone className="h-4 w-4" /> Central de Ads
                    </div>
                    <ChevronDown className="h-3 w-3" />
                </div>
                <div className="pl-9 pr-2 py-1.5 text-sm font-medium text-[#0070f3] border-l border-[#0070f3] ml-4">
                    Planejamento
                </div>
                <div className="pl-9 pr-2 py-1.5 text-sm text-slate-500 hover:text-slate-900 border-l border-slate-200 ml-4 flex items-center justify-between">
                    Guilhermina AI
                    <Sparkles className="h-3 w-3 text-amber-500" />
                </div>
            </div>
        ) : (
            // Standard
            <div className="flex items-center justify-between px-2 py-2 text-sm font-medium text-slate-900 bg-slate-100 rounded-md">
                <div className="flex items-center gap-3">
                    <Megaphone className="h-4 w-4" /> Central de Ads
                </div>
            </div>
        )}
    </div>
)

const FakeHeader = ({ children }: { children?: React.ReactNode }) => (
    <header className="h-14 border-b border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#000000] px-6 flex items-center gap-4 shrink-0 justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
            <span className="text-slate-400">Marketing</span>
            <span className="text-slate-200">/</span>
            <span className="text-slate-900">Central de Ads</span>
        </div>
        {children}
    </header>
)

const FakeContent = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex gap-4">
            <Card className="flex-1 shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">GMV Projetado</CardTitle></CardHeader><CardContent className="text-2xl font-bold">R$ 142.500</CardContent></Card>
            <Card className="flex-1 shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">ROAS Geral</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-emerald-500">6.4x</CardContent></Card>
        </div>
        <Card className="h-64 shadow-sm flex items-center justify-center text-slate-400 border-dashed bg-white">
            <div className="flex flex-col items-center gap-2">
                <Calendar className="h-8 w-8 text-slate-300" />
                <p>Gráfico de Planejamento Diário</p>
            </div>
        </Card>
    </div>
)

const FakeAIContent = () => (
    <div className="space-y-4 h-full flex flex-col">
        <div className="p-4 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-lg flex gap-3 text-sm text-blue-800 dark:text-blue-200">
            <Sparkles className="h-5 w-5 shrink-0 text-blue-600 mt-0.5" />
            <p><strong>Insight da Guilhermina:</strong> Aumente o orçamento no Mercado Livre entre as 18h e 22h, sua conversão aumenta em 45% nesse horário.</p>
        </div>
        <Card className="flex-1 shadow-sm flex items-center justify-center text-slate-400 border-dashed bg-white">
            <div className="flex flex-col items-center gap-2">
                <MessageSquare className="h-8 w-8 text-slate-300" />
                <p className="text-center text-xs px-8">Chat interativo e histórico de recomendações</p>
            </div>
        </Card>
    </div>
)

export default function SandboxPage() {
    return (
        <div className="min-h-screen bg-white text-slate-900 font-sans p-8">
            <div className="max-w-6xl mx-auto space-y-8">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight mb-2">Sandbox: Navegação da Central de Ads</h1>
                    <p className="text-slate-500">Explore 6 variantes de arquitetura de navegação para resolver o problema das abas soltas na tela.</p>
                </div>

                <Tabs defaultValue="v1" className="w-full">
                    <TabsList className="w-full flex justify-start border-b border-slate-200 rounded-none bg-transparent h-auto p-0 space-x-6">
                        <TabsTrigger value="v1" className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0070f3] data-[state=active]:text-[#0070f3] data-[state=active]:bg-transparent px-1 pb-3 text-sm font-medium text-slate-500">1. Submenu Lateral</TabsTrigger>
                        <TabsTrigger value="v2" className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0070f3] data-[state=active]:text-[#0070f3] data-[state=active]:bg-transparent px-1 pb-3 text-sm font-medium text-slate-500">2. Cab. Secundário</TabsTrigger>
                        <TabsTrigger value="v3" className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0070f3] data-[state=active]:text-[#0070f3] data-[state=active]:bg-transparent px-1 pb-3 text-sm font-medium text-slate-500">3. Cab. Principal</TabsTrigger>
                        <TabsTrigger value="v4" className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0070f3] data-[state=active]:text-[#0070f3] data-[state=active]:bg-transparent px-1 pb-3 text-sm font-medium text-slate-500">4. Split View</TabsTrigger>
                        <TabsTrigger value="v5" className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0070f3] data-[state=active]:text-[#0070f3] data-[state=active]:bg-transparent px-1 pb-3 text-sm font-medium text-slate-500">5. Drawer FAB</TabsTrigger>
                        <TabsTrigger value="v6" className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#0070f3] data-[state=active]:text-[#0070f3] data-[state=active]:bg-transparent px-1 pb-3 text-sm font-medium text-slate-500">6. Toggle Group</TabsTrigger>
                    </TabsList>

                    {/* V1: Menu Lateral */}
                    <TabsContent value="v1" className="pt-6 outline-none">
                        <FakeDashboard sidebar={<FakeSidebar variant={1} />} header={<FakeHeader />}>
                            <h2 className="text-xl font-bold mb-6 tracking-tight">Planejamento Diário</h2>
                            <FakeContent />
                        </FakeDashboard>
                    </TabsContent>

                    {/* V2: Secondary Header */}
                    <TabsContent value="v2" className="pt-6 outline-none">
                        <FakeDashboard 
                            sidebar={<FakeSidebar />} 
                            header={
                                <div className="flex flex-col shrink-0">
                                    <FakeHeader />
                                    <div className="h-12 border-b border-slate-200 bg-white px-6 flex items-end gap-6 shrink-0">
                                        <div className="text-sm font-semibold border-b-2 border-[#0070f3] text-[#0070f3] pb-3">Planejamento Diário</div>
                                        <div className="text-sm font-medium text-slate-500 pb-3 flex items-center gap-1">Guilhermina AI <Sparkles className="h-3 w-3" /></div>
                                    </div>
                                </div>
                            }
                        >
                            <FakeContent />
                        </FakeDashboard>
                    </TabsContent>

                    {/* V3: Primary Header Embedded */}
                    <TabsContent value="v3" className="pt-6 outline-none">
                        <FakeDashboard 
                            sidebar={<FakeSidebar />} 
                            header={
                                <FakeHeader>
                                    <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 shadow-inner">
                                        <div className="bg-white shadow-sm rounded-md px-3 py-1 text-xs font-semibold text-slate-900 border border-slate-200">Planejamento</div>
                                        <div className="px-3 py-1 text-xs font-medium text-slate-500 flex items-center gap-1">Guilhermina <Sparkles className="h-3 w-3" /></div>
                                    </div>
                                </FakeHeader>
                            }
                        >
                            <FakeContent />
                        </FakeDashboard>
                    </TabsContent>

                    {/* V4: Split View */}
                    <TabsContent value="v4" className="pt-6 outline-none">
                        <FakeDashboard sidebar={<FakeSidebar />} header={<FakeHeader />}>
                            <div className="flex gap-6 h-full">
                                <div className="w-[65%]">
                                    <h2 className="text-xl font-bold mb-6 tracking-tight">Planejamento Diário</h2>
                                    <FakeContent />
                                </div>
                                <div className="w-[35%] bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
                                    <div className="h-12 border-b border-slate-100 flex items-center px-4 font-semibold text-sm bg-slate-50 text-slate-900 gap-2 shrink-0">
                                        <Sparkles className="h-4 w-4 text-blue-600" />
                                        Guilhermina AI
                                    </div>
                                    <div className="p-4 flex-1 overflow-auto bg-slate-50/30">
                                        <FakeAIContent />
                                    </div>
                                </div>
                            </div>
                        </FakeDashboard>
                    </TabsContent>

                    {/* V5: Drawer FAB */}
                    <TabsContent value="v5" className="pt-6 outline-none">
                        <FakeDashboard sidebar={<FakeSidebar />} header={<FakeHeader />}>
                            <h2 className="text-xl font-bold mb-6 tracking-tight">Planejamento Diário</h2>
                            <FakeContent />
                            
                            {/* Fake Overlay Drawer partially open for visualization */}
                            <div className="absolute top-0 bottom-0 right-0 w-80 bg-white border-l shadow-2xl flex flex-col z-10 translate-x-4">
                                <div className="h-14 border-b flex justify-between items-center px-4 shrink-0">
                                    <div className="font-semibold flex items-center gap-2 text-sm"><Sparkles className="h-4 w-4 text-blue-600" /> Guilhermina AI</div>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200"><PanelRightClose className="h-4 w-4 text-slate-600" /></Button>
                                </div>
                                <div className="p-4 flex-1 overflow-auto"><FakeAIContent /></div>
                            </div>

                            {/* FAB Button */}
                            <div className="absolute bottom-6 right-8 z-20">
                                <Button className="rounded-full h-14 pl-5 pr-6 shadow-xl shadow-blue-500/20 gap-2 bg-blue-600 hover:bg-blue-700 text-white">
                                    <Sparkles className="h-5 w-5" />
                                    <span className="font-semibold">Insights da IA</span>
                                </Button>
                            </div>
                        </FakeDashboard>
                    </TabsContent>

                    {/* V6: Segmented Control */}
                    <TabsContent value="v6" className="pt-6 outline-none">
                        <FakeDashboard sidebar={<FakeSidebar />} header={<FakeHeader />}>
                            <div className="flex items-center justify-between mb-6">
                                <h2 className="text-xl font-bold tracking-tight">Planejamento Diário</h2>
                                <ToggleGroup type="single" defaultValue="plan" className="bg-slate-100 border border-slate-200 p-1 rounded-lg">
                                    <ToggleGroupItem value="plan" className="text-xs px-4 h-8 font-medium data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm rounded-md transition-all">
                                        Tabela
                                    </ToggleGroupItem>
                                    <ToggleGroupItem value="ai" className="text-xs px-4 h-8 font-medium data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm rounded-md transition-all gap-1.5 text-slate-500">
                                        <Sparkles className="h-3 w-3 text-amber-500" /> Inteligência Artificial
                                    </ToggleGroupItem>
                                </ToggleGroup>
                            </div>
                            <FakeContent />
                        </FakeDashboard>
                    </TabsContent>

                </Tabs>
            </div>
        </div>
    )
}
