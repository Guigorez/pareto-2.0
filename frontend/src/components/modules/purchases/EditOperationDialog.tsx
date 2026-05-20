"use client"

import React, { useState, useRef, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateOperation, deleteOperation, ImportOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, Check, ChevronDown, Trash2 } from 'lucide-react';
import { cn } from "@/lib/utils";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface EditOperationDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation | null;
    onSuccess: () => void;
    onDeleted: (id: number) => void;
}

const CONTAINER_TYPES = [
    { id: '20_dry', label: "20' Dry Standard" },
    { id: '40_dry', label: "40' Dry Standard" },
    { id: '40_hc', label: "40' High Cube (HC)" },
    { id: '45_hc', label: "45' High Cube" },
    { id: 'lcl', label: "LCL (Carga Fracionada)" },
    { id: 'reefer', label: "Refrigerado" },
    { id: 'open_top', label: "Open Top" },
    { id: 'flat_rack', label: "Flat Rack" },
];

export function EditOperationDialog({ open, onOpenChange, operation, onSuccess, onDeleted }: EditOperationDialogProps) {
    const [loading, setLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [containerType, setContainerType] = useState('40_hc');
    const [description, setDescription] = useState('');

    // Dropdown state
    const [openContainerDropdown, setOpenContainerDropdown] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (operation && open) {
            setName(operation.name || '');
            setContainerType(operation.container_type || '40_hc');
            setDescription(operation.description || '');
        }
    }, [operation, open]);

    useEffect(() => {
        if (!openContainerDropdown) return;
        const handler = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpenContainerDropdown(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [openContainerDropdown]);

    const handleUpdate = async () => {
        if (!operation) return;
        if (!name.trim()) {
            toast.error('O nome da operação é obrigatório');
            return;
        }

        setLoading(true);
        try {
            await updateOperation(operation.id, {
                name,
                container_type: containerType,
                description,
            });

            toast.success('Operação atualizada com sucesso!');
            onSuccess();
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to update operation:', error);
            toast.error('Erro ao atualizar operação');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!operation) return;
        
        setIsDeleting(true);
        try {
            await deleteOperation(operation.id);
            toast.success('Operação excluída com sucesso!');
            onDeleted(operation.id);
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to delete operation:', error);
            toast.error('Erro ao excluir operação');
        } finally {
            setIsDeleting(false);
        }
    };

    if (!operation) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[460px] p-0 rounded-lg border-slate-200 shadow-xl overflow-hidden bg-white">
                <div className="px-6 pt-6 pb-4">
                    <DialogTitle className="text-[14px] font-bold tracking-tight text-slate-900">
                        Editar Operação de Importação
                    </DialogTitle>
                    <DialogDescription className="text-[11px] text-slate-400 mt-1">
                        Atualize as informações gerais ou exclua a operação.
                    </DialogDescription>
                </div>

                <div className="border-t border-slate-100" />

                <div className="px-6 py-5 space-y-5">
                    <div>
                        <Label htmlFor="edit-name" className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                            Nome da Operação *
                        </Label>
                        <Input
                            id="edit-name"
                            placeholder="Ex: Operação Verão 2025"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full h-9 px-3 text-[12px] rounded-lg border border-slate-200 outline-none focus-visible:ring-4 focus-visible:ring-slate-50 focus-visible:border-slate-400 bg-white transition-all shadow-none placeholder:text-slate-300"
                        />
                    </div>

                    <div ref={containerRef} className="relative">
                        <Label htmlFor="edit-container-type" className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                            Container *
                        </Label>
                        <button
                            type="button"
                            onClick={() => setOpenContainerDropdown(!openContainerDropdown)}
                            className={cn(
                                "flex items-center justify-between w-full h-9 px-3 text-[12px] rounded-lg border border-slate-200 bg-white text-slate-700 transition-all shadow-none outline-none",
                                openContainerDropdown ? "ring-4 ring-slate-50 border-slate-400" : "focus:border-slate-400 focus:ring-4 focus:ring-slate-50"
                            )}
                        >
                            <span className={!containerType ? "text-slate-500" : ""}>
                                {containerType ? CONTAINER_TYPES.find(t => t.id === containerType)?.label : "Selecione o tipo"}
                            </span>
                            <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", openContainerDropdown && "rotate-180")} />
                        </button>

                        {openContainerDropdown && (
                            <div className="absolute left-0 top-full z-[100] mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg animate-in fade-in-0 zoom-in-95">
                                <div className="max-h-[200px] overflow-y-auto p-1 scrollbar-thin">
                                    {CONTAINER_TYPES.map((type) => (
                                        <button
                                            key={type.id}
                                            type="button"
                                            onClick={() => {
                                                setContainerType(type.id)
                                                setOpenContainerDropdown(false)
                                            }}
                                            className="flex w-full items-center justify-between rounded-md px-2 py-2 text-[12px] text-slate-700 hover:bg-slate-50 transition-colors"
                                        >
                                            {type.label}
                                            {type.id === containerType && <Check className="h-4 w-4 text-slate-900" />}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div>
                        <Label htmlFor="edit-description" className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">
                            Descrição
                        </Label>
                        <Textarea
                            id="edit-description"
                            placeholder="Notas sobre a operação..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full h-16 p-3 text-[12px] rounded-lg border border-slate-200 outline-none focus-visible:ring-4 focus-visible:ring-slate-50 focus-visible:border-slate-400 bg-white resize-none transition-all shadow-none placeholder:text-slate-300"
                        />
                    </div>
                </div>

                <div className="border-t border-slate-100" />
                <div className="flex items-center justify-between px-6 py-4">
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button
                                variant="ghost"
                                disabled={isDeleting}
                                className="text-[11px] font-medium text-rose-500 hover:text-rose-600 hover:bg-rose-50 transition-colors px-3 h-9"
                            >
                                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                Excluir
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="sm:max-w-[400px] rounded-2xl border border-slate-200 shadow-xl overflow-hidden p-0 gap-0">
                            <AlertDialogHeader className="px-6 pt-6 pb-4 text-left">
                                <AlertDialogTitle className="text-[15px] font-bold text-slate-900">Excluir Operação</AlertDialogTitle>
                                <AlertDialogDescription className="text-[13px] text-slate-500 leading-relaxed mt-2">
                                    Tem certeza que deseja excluir a operação <strong>{operation?.name}</strong>? Esta ação não pode ser desfeita e excluirá todos os containers associados.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end sm:justify-end gap-2">
                                <AlertDialogCancel className="mt-0 border-0 hover:bg-slate-200/50 text-[12px] font-medium h-9 px-4">Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={handleDelete}
                                    className="bg-rose-500 text-white hover:bg-rose-600 shadow-sm border border-rose-600/20 text-[12px] font-medium h-9 px-4"
                                >
                                    {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Excluir Operação'}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            onClick={() => onOpenChange(false)}
                            disabled={loading || isDeleting}
                            className="text-[11px] font-medium text-slate-400 hover:text-slate-700 hover:bg-transparent transition-colors px-0 h-auto"
                        >
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleUpdate}
                            disabled={loading || isDeleting}
                            className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 hover:bg-white transition-all shadow-sm flex items-center gap-2"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    <span>Salvando...</span>
                                </>
                            ) : (
                                <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Salvar</span>
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
