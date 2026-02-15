'use client'

import { useState, useEffect } from "react"
import { Plus, Pencil, Trash2, Check, X, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import api from "@/services/api"
import { cn } from "@/lib/utils"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"

interface Category {
    id: number
    name: string
    color: string
}

export function CategoryManager() {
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
        <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                    <Tag className="h-5 w-5 text-primary" />
                    Gerenciar Categorias
                </DialogTitle>
                <DialogDescription>
                    Adicione, edite ou remova as categorias de lançamentos.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4">
                <div className="flex items-center gap-2">
                    <Input
                        placeholder="Nova categoria..."
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyUp={(e) => e.key === 'Enter' && handleCreate()}
                    />
                    <Button size="sm" onClick={handleCreate} disabled={isLoading}>
                        <Plus className="h-4 w-4" />
                    </Button>
                </div>

                <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                    {categories.length === 0 ? (
                        <p className="text-center text-sm text-slate-500 py-4">Nenhuma categoria cadastrada.</p>
                    ) : (
                        categories.map((category) => (
                            <div key={category.id} className="flex items-center justify-between group bg-slate-50 dark:bg-slate-900/50 p-2 rounded-lg border border-transparent hover:border-slate-100 dark:hover:border-slate-800 transition-all">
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
                                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: category.color || '#64748b' }} />
                                            <span className="text-sm font-medium">{category.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => {
                                                setEditingId(category.id)
                                                setEditName(category.name)
                                            }}>
                                                <Pencil className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-500" onClick={() => handleDelete(category.id)}>
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>

            <ConfirmDialog
                isOpen={confirmDeleteId !== null}
                onClose={() => setConfirmDeleteId(null)}
                onConfirm={executeDelete}
                title="Excluir Categoria"
                description="Tem certeza que deseja excluir esta categoria? Todas as associações serão removidas."
            />
        </DialogContent>
    )
}
