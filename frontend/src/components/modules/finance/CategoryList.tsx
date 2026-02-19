'use client'

import { useState, useEffect } from "react"
import { Plus, Pencil, Trash2, Check, X, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import api from "@/services/api"
import { cn } from "@/lib/utils"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"

interface Category {
    id: number
    name: string
    color: string
}

export function CategoryList() {
    const [categories, setCategories] = useState<Category[]>([])
    const [isLoading, setIsLoading] = useState(false)
    const [newCategoryName, setNewCategoryName] = useState("")
    const [editingId, setEditingId] = useState<number | null>(null)
    const [editName, setEditName] = useState("")
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

    useEffect(() => {
        fetchCategories()
    }, [])

    const fetchCategories = async () => {
        try {
            const response = await api.get("/finance/categories")
            setCategories(response.data)
        } catch (error) {
            console.error("Failed to fetch categories", error)
        }
    }

    const handleCreate = async () => {
        if (!newCategoryName.trim()) return
        try {
            setIsLoading(true)
            await api.post("/finance/categories", { name: newCategoryName })
            setNewCategoryName("")
            fetchCategories()
        } catch (error) {
            console.error("Failed to create category", error)
        } finally {
            setIsLoading(false)
        }
    }

    const handleUpdate = async (id: number) => {
        if (!editName.trim()) return
        try {
            await api.put(`/finance/categories/${id}`, { name: editName })
            setEditingId(null)
            fetchCategories()
        } catch (error) {
            console.error("Failed to update category", error)
        }
    }

    const handleDelete = async (id: number) => {
        setConfirmDeleteId(id)
    }

    const executeDelete = async () => {
        if (confirmDeleteId === null) return
        const id = confirmDeleteId
        try {
            await api.delete(`/finance/categories/${id}`)
            fetchCategories()
        } catch (error) {
            console.error("Failed to delete category", error)
        }
    }

    return (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-bold tracking-tight">Categorias</h2>
                    <p className="text-xs text-muted-foreground">Gerencie as categorias dos seus lançamentos.</p>
                </div>
                <div className="flex items-center gap-2">
                    <Input
                        placeholder="Nova categoria..."
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        className="h-9 w-48"
                        onKeyUp={(e) => e.key === 'Enter' && handleCreate()}
                    />
                    <Button size="sm" onClick={handleCreate} disabled={isLoading} className="gap-2">
                        <Plus className="h-4 w-4" />
                        Adicionar
                    </Button>
                </div>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {categories.length === 0 && !isLoading ? (
                    <div className="col-span-full py-12 text-center text-slate-400">
                        <Tag className="mx-auto h-8 w-8 opacity-20 mb-2" />
                        <p className="text-sm">Nenhuma categoria cadastrada.</p>
                    </div>
                ) : (
                    categories.map((category) => (
                        <div key={category.id} className="flex items-center justify-between group bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-all">
                            {editingId === Number(category.id) ? (
                                <div className="flex items-center gap-2 flex-1">
                                    <Input
                                        size="sm"
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        className="h-8"
                                        autoFocus
                                    />
                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600" onClick={() => handleUpdate(Number(category.id))}>
                                        <Check className="h-4 w-4" />
                                    </Button>
                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-rose-600" onClick={() => setEditingId(null)}>
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-center gap-3">
                                        <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: category.color || '#64748b' }} />
                                        <span className="text-sm font-semibold tracking-tight">{category.name}</span>
                                    </div>
                                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => {
                                            setEditingId(category.id)
                                            setEditName(category.name)
                                        }}>
                                            <Pencil className="h-4 w-4 text-slate-400" />
                                        </Button>
                                        <Button size="icon" variant="ghost" className="h-8 w-8 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => handleDelete(category.id)}>
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </>
                            )}
                        </div>
                    ))
                )}
            </div>

            <ConfirmDialog
                isOpen={confirmDeleteId !== null}
                onClose={() => setConfirmDeleteId(null)}
                onConfirm={executeDelete}
                title="Excluir Categoria"
                description="Tem certeza que deseja excluir esta categoria? Todas as associações serão removidas."
            />
        </div>
    )
}
