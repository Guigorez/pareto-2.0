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
import { Plus, Edit2, Trash2, Tag } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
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
            <DialogContent className="sm:max-w-xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl text-foreground duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
                <DialogHeader className="p-5 border-b border-zinc-200/80 dark:border-zinc-800/80 flex-shrink-0">
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Tag className="w-4 h-4 text-indigo-500 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none" />
                        <span>Gestão de Categorias Financeiras</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Gerencie o catálogo de categorias para classificação de contas e despesas.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                    {/* Form Area */}
                    {isFormOpen ? (
                        <div className="card-surface-elevated bg-zinc-50/70 dark:bg-[#18181b] p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-3 animate-enter-smooth motion-reduce:animate-none">
                            <h3 className="font-semibold text-xs text-foreground">
                                {editingCategory ? "Editar Categoria" : "Nova Categoria"}
                            </h3>
                            <div className="flex gap-3 items-end">
                                <div className="space-y-1.5 flex-1">
                                    <Label className="text-[11px] font-medium text-foreground">Nome da Categoria</Label>
                                    <Input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Ex: Água, Luz, Internet, Fornecedores..."
                                        className="h-8 text-xs bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    />
                                </div>
                                <div className="space-y-1.5 w-[70px]">
                                    <Label className="text-[11px] font-medium text-foreground">Cor</Label>
                                    <Input
                                        type="color"
                                        value={color}
                                        onChange={(e) => setColor(e.target.value)}
                                        className="h-8 p-1 bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 motion-reduce:transform-none"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200/60 dark:border-zinc-800/60">
                                <Button variant="outline" onClick={resetForm} size="sm" className="active:scale-[0.97] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none">
                                    Cancelar
                                </Button>
                                <Button 
                                    onClick={handleSave} 
                                    size="sm" 
                                    disabled={isCreating || isUpdating}
                                    className="gap-1.5 active:scale-[0.97] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none"
                                >
                                    {(isCreating || isUpdating) && <Spinner size="xs" variant="inverted" />}
                                    Salvar Categoria
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex justify-end animate-enter-smooth motion-reduce:animate-none">
                            <Button 
                                onClick={() => setIsFormOpen(true)} 
                                size="sm" 
                                className="gap-1.5 active:scale-[0.97] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Adicionar Categoria</span>
                            </Button>
                        </div>
                    )}

                    {/* List Area */}
                    <div className="border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl overflow-hidden bg-white dark:bg-[#131316]">
                        <Table className="text-xs">
                            <TableHeader className="bg-zinc-50/70 dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 font-medium text-[11px] border-b border-zinc-200/80 dark:border-zinc-800/80">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="w-[40px] px-3"></TableHead>
                                    <TableHead className="px-3 py-2.5 font-medium">Nome</TableHead>
                                    <TableHead className="w-[90px] px-3 py-2.5 text-center font-medium">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                                {isLoading ? (
                                    <TableRow>
                                        <TableCell colSpan={3} className="h-24 text-center">
                                            <div className="flex justify-center">
                                                <Spinner size="md" variant="primary" />
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : categories.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={3} className="h-24 text-center text-xs text-muted-foreground">
                                            Nenhuma categoria cadastrada.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    categories.map((category, index) => (
                                        <TableRow
                                            key={category.id}
                                            className="hover:bg-muted/30 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] animate-enter-smooth motion-reduce:animate-none"
                                            style={{ animationDelay: `${Math.min(index * 26, 208)}ms` }}
                                        >
                                            <TableCell className="px-3 py-2.5">
                                                <div
                                                    className="w-3.5 h-3.5 rounded-full border border-black/10 transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                                    style={{ backgroundColor: category.color || "#64748b" }}
                                                />
                                            </TableCell>
                                            <TableCell className="px-3 py-2.5 font-medium text-foreground">
                                                {category.name}
                                            </TableCell>
                                            <TableCell className="px-3 py-2.5 text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="w-8 h-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md cursor-pointer transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 motion-reduce:transform-none"
                                                        onClick={() => handleOpenEdit(category)}
                                                    >
                                                        <Edit2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="w-8 h-8 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md cursor-pointer transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 motion-reduce:transform-none"
                                                        onClick={() => setCategoryToDelete(category)}
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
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
