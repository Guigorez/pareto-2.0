'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ImportOperation, getOperations, createOperation, updateOperation, deleteOperation } from '@/api/purchase';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Plus, LayoutGrid, List, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { OperationCard } from './OperationCard';
import { OperationsTable } from './OperationsTable';
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function OperationsList() {
    const router = useRouter();
    const [operations, setOperations] = useState<ImportOperation[]>([]);
    const [loading, setLoading] = useState(true);

    // Create Mode state
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newOpName, setNewOpName] = useState('');

    // Edit Mode state
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [editingOp, setEditingOp] = useState<ImportOperation | null>(null);
    const [editName, setEditName] = useState('');

    // Delete state
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [opToDelete, setOpToDelete] = useState<number | null>(null);

    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    useEffect(() => {
        loadOperations();
    }, []);

    async function loadOperations() {
        try {
            const data = await getOperations();
            setOperations(data);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao carregar operações');
        } finally {
            setLoading(false);
        }
    }

    async function handleCreate() {
        if (!newOpName) return;
        try {
            await createOperation({ name: newOpName, status: 'planning' });
            toast.success('Operação criada com sucesso!');
            setIsCreateOpen(false);
            setNewOpName('');
            loadOperations();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao criar operação');
        }
    }

    async function handleUpdate() {
        if (!editingOp || !editName) return;
        try {
            await updateOperation(editingOp.id, { name: editName });
            toast.success('Operação atualizada!');
            setIsEditOpen(false);
            setEditingOp(null);
            loadOperations();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar operação');
        }
    }

    async function handleDelete() {
        if (!opToDelete) return;
        try {
            await deleteOperation(opToDelete);
            toast.success('Operação excluída com sucesso');
            setIsDeleteOpen(false);
            setOpToDelete(null);
            loadOperations();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao excluir operação');
        }
    }

    const openEditDialog = (op: ImportOperation) => {
        setEditingOp(op);
        setEditName(op.name);
        setIsEditOpen(true);
    };

    const confirmDelete = (id: number) => {
        setOpToDelete(id);
        setIsDeleteOpen(true);
    };

    if (loading) {
        return <div className="flex justify-center p-8"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Operações de Importação</h1>
                    <p className="text-muted-foreground">Gerencie suas pastas de processos e premissas globais.</p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="bg-muted p-1 rounded-lg">
                        <ToggleGroup type="single" value={viewMode} onValueChange={(value) => value && setViewMode(value as 'grid' | 'list')}>
                            <ToggleGroupItem value="grid" aria-label="Grid View" size="sm">
                                <LayoutGrid className="h-4 w-4" />
                            </ToggleGroupItem>
                            <ToggleGroupItem value="list" aria-label="List View" size="sm">
                                <List className="h-4 w-4" />
                            </ToggleGroupItem>
                        </ToggleGroup>
                    </div>

                    <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                        <DialogTrigger asChild>
                            <Button>
                                <Plus className="mr-2 h-4 w-4" /> Nova Operação
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Nova Operação de Importação</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label htmlFor="opName">Nome da Operação</Label>
                                    <Input
                                        id="opName"
                                        placeholder="Ex: Operação Verão 2024"
                                        value={newOpName}
                                        onChange={(e) => setNewOpName(e.target.value)}
                                    />
                                </div>
                            </div>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancelar</Button>
                                <Button onClick={handleCreate} disabled={!newOpName}>Criar</Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* Edit Dialog */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Editar Operação</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="editName">Nome da Operação</Label>
                            <Input
                                id="editName"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditOpen(false)}>Cancelar</Button>
                        <Button onClick={handleUpdate} disabled={!editName}>Salvar</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Alert */}
            <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <div className="flex items-center gap-2 text-red-600 mb-2">
                            <AlertTriangle className="h-5 w-5" />
                            <AlertDialogTitle>Excluir Operação?</AlertDialogTitle>
                        </div>
                        <AlertDialogDescription>
                            Esta ação não pode ser desfeita. Isso excluirá permanentemente a operação
                            e desvinculará todos os contêineres e itens associados.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                            Excluir Permanentemente
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {operations.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-12 border rounded-lg border-dashed bg-muted/20">
                    <div className="rounded-full bg-primary/10 p-3 mb-4">
                        <LayoutGrid className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="text-lg font-semibold">Nenhuma operação encontrada</h3>
                    <p className="text-muted-foreground text-center max-w-sm mb-4">
                        Comece criando uma nova operação de importação para gerenciar containers e produtos.
                    </p>
                    <Button variant="outline" onClick={() => setIsCreateOpen(true)}>
                        Criar Primeira Operação
                    </Button>
                </div>
            ) : (
                <>
                    {viewMode === 'grid' ? (
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {operations.map(op => (
                                <OperationCard
                                    key={op.id}
                                    operation={op}
                                    onDelete={confirmDelete}
                                    onEdit={openEditDialog}
                                />
                            ))}
                        </div>
                    ) : (
                        <OperationsTable
                            operations={operations}
                            onDelete={confirmDelete}
                            onEdit={openEditDialog}
                        />
                    )}
                </>
            )}
        </div>
    );
}
