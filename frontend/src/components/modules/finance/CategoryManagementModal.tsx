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
            <DialogContent className="sm:max-w-[540px] max-h-[85vh] flex flex-col p-0 overflow-hidden bg-card border-border rounded-xl shadow-xl text-foreground">
                <DialogHeader className="p-5 border-b border-border flex-shrink-0">
                    <DialogTitle className="flex items-center gap-2 text-base font-bold font-display text-foreground">
                        <Tag className="w-4 h-4 text-primary" />
                        <span>Gestão de Categorias Financeiras</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Gerencie o catálogo de categorias para classificação de contas e despesas.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                    {/* Form Area */}
                    {isFormOpen ? (
                        <div className="bg-muted/30 p-4 rounded-xl border border-border space-y-3 shadow-2xs">
                            <h3 className="font-bold text-xs uppercase tracking-wider text-foreground">
                                {editingCategory ? "Editar Categoria" : "Nova Categoria"}
                            </h3>
                            <div className="flex gap-3 items-end">
                                <div className="space-y-1.5 flex-1">
                                    <Label className="text-[11px] font-medium text-foreground">Nome da Categoria</Label>
                                    <Input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Ex: Água, Luz, Internet, Fornecedores..."
                                        className="h-8 text-xs bg-background border-border shadow-2xs"
                                    />
                                </div>
                                <div className="space-y-1.5 w-[70px]">
                                    <Label className="text-[11px] font-medium text-foreground">Cor</Label>
                                    <Input
                                        type="color"
                                        value={color}
                                        onChange={(e) => setColor(e.target.value)}
                                        className="h-8 p-1 bg-background border-border shadow-2xs cursor-pointer"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
                                <Button variant="outline" onClick={resetForm} size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground">
                                    Cancelar
                                </Button>
                                <Button 
                                    onClick={handleSave} 
                                    size="sm" 
                                    disabled={isCreating || isUpdating}
                                    className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs"
                                >
                                    {(isCreating || isUpdating) && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                                    Salvar Categoria
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex justify-end">
                            <Button 
                                onClick={() => setIsFormOpen(true)} 
                                size="sm" 
                                className="h-8 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Adicionar Categoria</span>
                            </Button>
                        </div>
                    )}

                    {/* List Area */}
                    <div className="border border-border rounded-xl overflow-hidden shadow-2xs bg-card">
                        <Table className="text-xs">
                            <TableHeader className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="w-[40px] px-3"></TableHead>
                                    <TableHead className="px-3 py-2.5 font-semibold">Nome</TableHead>
                                    <TableHead className="w-[90px] px-3 py-2.5 text-center font-semibold">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border">
                                {isLoading ? (
                                    <TableRow>
                                        <TableCell colSpan={3} className="h-24 text-center">
                                            <Loader2 className="w-5 h-5 animate-spin mx-auto text-muted-foreground" />
                                        </TableCell>
                                    </TableRow>
                                ) : categories.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={3} className="h-24 text-center text-xs text-muted-foreground">
                                            Nenhuma categoria cadastrada.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    categories.map((category) => (
                                        <TableRow key={category.id} className="hover:bg-muted/30 transition-colors">
                                            <TableCell className="px-3 py-2.5">
                                                <div
                                                    className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-2xs"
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
                                                        className="w-7 h-7 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md cursor-pointer"
                                                        onClick={() => handleOpenEdit(category)}
                                                    >
                                                        <Edit2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="w-7 h-7 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md cursor-pointer"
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
