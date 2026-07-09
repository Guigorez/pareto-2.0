"use client"

import { useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { getFactories, deleteFactory, SupplierFactory } from "@/api/factory"
import { FactoryFormDialog } from "@/components/modules/purchases/factories/FactoryFormDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"

export default function FactoriesPage() {
    const [search, setSearch] = useState("")
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingFactory, setEditingFactory] = useState<SupplierFactory | null>(null)
    const queryClient = useQueryClient()

    const { data: factories = [], isLoading } = useQuery({
        queryKey: ['factories', search],
        queryFn: () => getFactories(search),
    })

    const deleteMutation = useMutation({
        mutationFn: deleteFactory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['factories'] })
            toast.success("Fábrica excluída com sucesso.")
        },
        onError: () => {
            toast.error("Erro ao excluir fábrica.")
        }
    })

    const handleEdit = (factory: SupplierFactory) => {
        setEditingFactory(factory)
        setIsFormOpen(true)
    }

    const handleDelete = (id: number) => {
        if (confirm("Tem certeza que deseja excluir esta fábrica?")) {
            deleteMutation.mutate(id)
        }
    }

    return (
        <div className="p-6 bg-white w-full min-h-screen">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Fábricas e Fornecedores</h1>
                    <p className="text-sm text-slate-500">Gerencie informações cadastrais, bancárias e de despachantes.</p>
                </div>
                <div className="flex gap-4">
                    <Input 
                        placeholder="Buscar fábrica..." 
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-64"
                    />
                    <Button onClick={() => {
                        setEditingFactory(null)
                        setIsFormOpen(true)
                    }}>
                        + Nova Fábrica
                    </Button>
                </div>
            </div>

            {isLoading ? (
                <div className="text-center py-10 text-slate-400">Carregando...</div>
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
                                {factory.mold_seller_name && (
                                    <div className="text-sm pt-2 border-t border-slate-50 mt-2">
                                        <span className="text-slate-400 text-xs uppercase tracking-wider block mb-1">Mold Seller</span>
                                        <p className="text-slate-700 truncate">{factory.mold_seller_name}</p>
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                                <Button variant="outline" size="sm" onClick={() => handleEdit(factory)}>Editar</Button>
                                <Button variant="destructive" size="sm" onClick={() => handleDelete(factory.id)}>Excluir</Button>
                            </div>
                        </div>
                    ))}
                    
                    {factories.length === 0 && (
                        <div className="col-span-full text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                            Nenhuma fábrica encontrada. Clique em "Nova Fábrica" para cadastrar.
                        </div>
                    )}
                </div>
            )}

            <FactoryFormDialog 
                open={isFormOpen} 
                onOpenChange={setIsFormOpen} 
                factory={editingFactory} 
            />
        </div>
    )
}
