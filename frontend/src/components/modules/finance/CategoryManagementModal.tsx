import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    useCategories,
    useCreateCategory,
    useUpdateCategory,
    useDeleteCategory,
} from "@/hooks/use-finance";
import { FinancialCategory } from "@/types/finance";
import { Loader2, Plus, Edit2, Trash2, Tag } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

interface CategoryManagementModalProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    initialMode?: "list" | "create";
}

export function CategoryManagementModal({ isOpen, onOpenChange, initialMode = "list" }: CategoryManagementModalProps) {
    const { data: categories = [], isLoading } = useCategories();
    const { mutateAsync: createCategory, isPending: isCreating } = useCreateCategory();
    const { mutateAsync: updateCategory, isPending: isUpdating } = useUpdateCategory();
    const { mutateAsync: deleteCategory, isPending: isDeleting } = useDeleteCategory();

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<FinancialCategory | null>(null);
    const [name, setName] = useState("");
    const [color, setColor] = useState("#64748b");

    const [categoryToDelete, setCategoryToDelete] = useState<FinancialCategory | null>(null);

    const resetForm = () => {
        setIsFormOpen(false);
        setEditingCategory(null);
        setName("");
        setColor("#64748b");
    };

    useEffect(() => {
        if (isOpen) {
            if (initialMode === "create") {
                setIsFormOpen(true);
                setEditingCategory(null);
                setName("");
                setColor("#64748b");
            } else {
                setIsFormOpen(false);
            }
        }
    }, [isOpen, initialMode]);

    const handleOpenEdit = (category: FinancialCategory) => {
        setEditingCategory(category);
        setName(category.name);
        setColor(category.color || "#64748b");
        setIsFormOpen(true);
    };

    const handleSave = async () => {
        if (!name.trim()) {
            toast.error("O nome da categoria é obrigatório.");
            return;
        }

        try {
            if (editingCategory) {
                await updateCategory({
                    id: editingCategory.id,
                    data: { name, color },
                });
                toast.success("Categoria atualizada com sucesso!");
            } else {
                await createCategory({ name, color });
                toast.success("Categoria criada com sucesso!");
            }
            resetForm();
        } catch (error) {
            toast.error("Erro ao salvar categoria.");
        }
    };

    const handleConfirmDelete = async () => {
        if (!categoryToDelete) return;
        try {
            await deleteCategory(categoryToDelete.id);
            toast.success("Categoria removida com sucesso!");
        } catch (error) {
            toast.error("Erro ao remover categoria. Ela pode estar em uso.");
        } finally {
            setCategoryToDelete(null);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[600px] h-[80vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-gray-200 dark:border-gray-800">
                <DialogHeader className="p-6 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
                    <DialogTitle className="flex items-center gap-2 text-xl">
                        <Tag className="w-5 h-5 text-blue-500" />
                        Gestão de Categorias
                    </DialogTitle>
                    <DialogDescription>
                        Gerencie o dicionário de sugestões de categorias para lançamentos.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
                    {/* Form Area */}
                    {isFormOpen ? (
                        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 space-y-4">
                            <h3 className="font-semibold text-sm">
                                {editingCategory ? "Editar Categoria" : "Nova Categoria"}
                            </h3>
                            <div className="flex gap-4 items-end">
                                <div className="space-y-2 flex-1">
                                    <Label>Nome</Label>
                                    <Input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Ex: Água, Luz, Internet..."
                                        className="bg-white dark:bg-slate-900"
                                    />
                                </div>
                                <div className="space-y-2 w-[100px]">
                                    <Label>Cor</Label>
                                    <Input
                                        type="color"
                                        value={color}
                                        onChange={(e) => setColor(e.target.value)}
                                        className="h-10 p-1 bg-white dark:bg-slate-900 cursor-pointer"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <Button variant="ghost" onClick={resetForm} size="sm">
                                    Cancelar
                                </Button>
                                <Button onClick={handleSave} size="sm" disabled={isCreating || isUpdating}>
                                    {(isCreating || isUpdating) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                    Salvar
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex justify-end">
                            <Button onClick={() => setIsFormOpen(true)} size="sm" className="gap-2">
                                <Plus className="w-4 h-4" />
                                Adicionar Categoria
                            </Button>
                        </div>
                    )}

                    {/* List Area */}
                    <div className="border border-gray-100 dark:border-gray-800 rounded-xl overflow-hidden">
                        <Table>
                            <TableHeader className="bg-gray-50 dark:bg-slate-800/50">
                                <TableRow>
                                    <TableHead className="w-[40px]"></TableHead>
                                    <TableHead>Nome</TableHead>
                                    <TableHead className="w-[100px] text-center">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    <TableRow>
                                        <TableCell colSpan={3} className="h-24 text-center">
                                            <Loader2 className="w-6 h-6 animate-spin mx-auto text-gray-400" />
                                        </TableCell>
                                    </TableRow>
                                ) : categories.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={3} className="h-24 text-center text-gray-400">
                                            Nenhuma categoria cadastrada.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    categories.map((category) => (
                                        <TableRow key={category.id}>
                                            <TableCell>
                                                <div
                                                    className="w-4 h-4 rounded-full border border-black/10 dark:border-white/10"
                                                    style={{ backgroundColor: category.color || "#64748b" }}
                                                />
                                            </TableCell>
                                            <TableCell className="font-medium text-gray-900 dark:text-gray-100">
                                                {category.name}
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="w-8 h-8 text-gray-500 hover:text-blue-600"
                                                        onClick={() => handleOpenEdit(category)}
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="w-8 h-8 text-gray-500 hover:text-red-600"
                                                        onClick={() => setCategoryToDelete(category)}
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </div>
            </DialogContent>

            <ConfirmDialog
                isOpen={!!categoryToDelete}
                onClose={() => setCategoryToDelete(null)}
                title="Excluir Categoria"
                description={`Tem certeza que deseja excluir "${categoryToDelete?.name}"? Esta ação removerá a categoria do dicionário de sugestões.`}
                onConfirm={handleConfirmDelete}
                confirmLabel={isDeleting ? "Excluindo..." : "Excluir"}
                variant="destructive"
            />
        </Dialog>
    );
}
