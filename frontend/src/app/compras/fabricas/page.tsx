"use client"

import { useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { getFactories, deleteFactory, SupplierFactory, getMoldFactories, deleteMoldFactory, MoldFactory } from "@/api/factory"
import { FactoryFormDialog } from "@/components/modules/purchases/factories/FactoryFormDialog"
import { MoldFormDialog } from "@/components/modules/purchases/factories/MoldFormDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"

export default function FactoriesPage() {
    const [search, setSearch] = useState("")
    const [activeTab, setActiveTab] = useState("products")
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingFactory, setEditingFactory] = useState<SupplierFactory | null>(null)
    const [editingMold, setEditingMold] = useState<MoldFactory | null>(null)
    const queryClient = useQueryClient()

    const { data: factories = [], isLoading: isLoadingFactories } = useQuery({
        queryKey: ['factories', search],
        queryFn: () => getFactories(search),
    })

    const { data: moldFactories = [], isLoading: isLoadingMolds } = useQuery({
        queryKey: ['mold-factories', search],
        queryFn: () => getMoldFactories(search),
    })

    const deleteFactoryMutation = useMutation({
        mutationFn: deleteFactory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['factories'] })
            toast.success("Fábrica excluída com sucesso.")
        },
        onError: () => toast.error("Erro ao excluir fábrica.")
    })

    const deleteMoldMutation = useMutation({
        mutationFn: deleteMoldFactory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['mold-factories'] })
            toast.success("Fábrica de Molde excluída com sucesso.")
        },
        onError: () => toast.error("Erro ao excluir fábrica de molde.")
    })

    const handleEditFactory = (factory: SupplierFactory) => {
        setEditingFactory(factory)
        setIsFormOpen(true)
    }

    const handleEditMold = (mold: MoldFactory) => {
        setEditingMold(mold)
        setIsFormOpen(true)
    }

    return (
        <div className="p-6 bg-white w-full min-h-screen">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Fornecedores</h1>
                    <p className="text-sm text-slate-500">Gerencie informações cadastrais, bancárias e de despachantes.</p>
                </div>
                <div className="flex gap-4">
                    <Input 
                        placeholder="Buscar..." 
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-64"
                    />
                    <Button onClick={() => {
                        if (activeTab === "products") {
                            setEditingFactory(null)
                        } else {
                            setEditingMold(null)
                        }
                        setIsFormOpen(true)
                    }}>
                        + {activeTab === "products" ? "Nova Fábrica" : "Novo Molde"}
                    </Button>
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="mb-6 bg-slate-100/50 p-1 rounded-lg">
                    <TabsTrigger value="products" className="rounded-md px-6 py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm">
                        Fábricas de Produto
                    </TabsTrigger>
                    <TabsTrigger value="molds" className="rounded-md px-6 py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm">
                        Fábricas de Moldes
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="products">
                    {isLoadingFactories ? (
                        <div className="text-center py-10 text-slate-400">Carregando fábricas...</div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {factories.map((factory) => (
                                <div key={factory.id} className="border border-slate-200 rounded-xl p-5 hover:shadow-md transition-shadow bg-white">
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h3 className="font-bold text-slate-800 text-lg">{factory.name}</h3>
                                            {factory.signatory_company && (
                                                <p className="text-xs text-slate-500">{factory.signatory_company}</p>
                                            )}
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-3 mb-6">
                                        <div className="text-sm">
                                            <span className="text-slate-400 text-xs uppercase tracking-wider block mb-1">Despachante</span>
                                            <p className="text-slate-700 truncate">{factory.shipper_name || 'N/I'}</p>
                                        </div>
                                        <div className="text-sm">
                                            <span className="text-slate-400 text-xs uppercase tracking-wider block mb-1">Fabricante</span>
                                            <p className="text-slate-700 truncate">{factory.factory_name || 'N/I'}</p>
                                        </div>
                                        <div className="text-sm">
                                            <span className="text-slate-400 text-xs uppercase tracking-wider block mb-1">Banco Beneficiário</span>
                                            <p className="text-slate-700 truncate">{factory.beneficiary_bank || 'N/I'}</p>
                                        </div>
                                    </div>

                                    <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                                        <Button variant="outline" size="sm" onClick={() => handleEditFactory(factory)}>Editar</Button>
                                        <Button variant="destructive" size="sm" onClick={() => confirm("Excluir?") && deleteFactoryMutation.mutate(factory.id)}>Excluir</Button>
                                    </div>
                                </div>
                            ))}
                            {factories.length === 0 && (
                                <div className="col-span-full text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                    Nenhuma fábrica encontrada.
                                </div>
                            )}
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="molds">
                    {isLoadingMolds ? (
                        <div className="text-center py-10 text-slate-400">Carregando moldes...</div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {moldFactories.map((mold) => (
                                <div key={mold.id} className="border border-slate-200 rounded-xl p-5 hover:shadow-md transition-shadow bg-white">
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h3 className="font-bold text-slate-800 text-lg">{mold.name}</h3>
                                            {mold.signatory_company && (
                                                <p className="text-xs text-slate-500">{mold.signatory_company}</p>
                                            )}
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-3 mb-6">
                                        <div className="text-sm">
                                            <span className="text-slate-400 text-xs uppercase tracking-wider block mb-1">Seller</span>
                                            <p className="text-slate-700 truncate">{mold.seller_name || 'N/I'}</p>
                                        </div>
                                        <div className="text-sm">
                                            <span className="text-slate-400 text-xs uppercase tracking-wider block mb-1">Banco Beneficiário</span>
                                            <p className="text-slate-700 truncate">{mold.beneficiary_bank || 'N/I'}</p>
                                        </div>
                                    </div>

                                    <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                                        <Button variant="outline" size="sm" onClick={() => handleEditMold(mold)}>Editar</Button>
                                        <Button variant="destructive" size="sm" onClick={() => confirm("Excluir?") && deleteMoldMutation.mutate(mold.id)}>Excluir</Button>
                                    </div>
                                </div>
                            ))}
                            {moldFactories.length === 0 && (
                                <div className="col-span-full text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                    Nenhum molde encontrado.
                                </div>
                            )}
                        </div>
                    )}
                </TabsContent>
            </Tabs>

            {activeTab === "products" ? (
                <FactoryFormDialog 
                    open={isFormOpen} 
                    onOpenChange={setIsFormOpen} 
                    factory={editingFactory} 
                />
            ) : (
                <MoldFormDialog 
                    open={isFormOpen} 
                    onOpenChange={setIsFormOpen} 
                    mold={editingMold} 
                />
            )}
        </div>
    )
}

