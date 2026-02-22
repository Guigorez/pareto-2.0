"use client"

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';

interface CreateOperationDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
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

export function CreateOperationDialog({ open, onOpenChange }: CreateOperationDialogProps) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [containerType, setContainerType] = useState('40_hc');
    const [description, setDescription] = useState('');

    const handleCreate = async () => {
        if (!name.trim()) {
            toast.error('O nome da operação é obrigatório');
            return;
        }

        setLoading(true);
        try {
            const newOp = await createOperation({
                name,
                container_type: containerType,
                description,
                status: 'planning'
            });

            toast.success('Operação criada com sucesso!');
            onOpenChange(false);

            // Redirect to the new operation's overview page
            router.push(`/purchases/planning?operationId=${newOp.id}`);

            // Reset form
            setName('');
            setContainerType('40_hc');
            setDescription('');
        } catch (error) {
            console.error('Failed to create operation:', error);
            toast.error('Erro ao criar operação');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle className="text-xl font-bold text-slate-900">Nova Operação de Importação</DialogTitle>
                    <DialogDescription>
                        Preencha os dados básicos para iniciar o planejamento da sua importação.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-6 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="name" className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                            Nome da Operação *
                        </Label>
                        <Input
                            id="name"
                            placeholder="Ex: Operação Verão 2025"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="bg-slate-50 border-slate-200"
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="container-type" className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                            Tipo de Container *
                        </Label>
                        <Select value={containerType} onValueChange={setContainerType}>
                            <SelectTrigger className="bg-slate-50 border-slate-200">
                                <SelectValue placeholder="Selecione o tipo" />
                            </SelectTrigger>
                            <SelectContent>
                                {CONTAINER_TYPES.map((type) => (
                                    <SelectItem key={type.id} value={type.id}>
                                        {type.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="description" className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                            Descrição (opcional)
                        </Label>
                        <Textarea
                            id="description"
                            placeholder="Notas sobre a operação..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="bg-slate-50 border-slate-200 min-h-[100px]"
                        />
                    </div>
                </div>

                <DialogFooter className="gap-3 sm:gap-0">
                    <Button
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                        disabled={loading}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleCreate}
                        disabled={loading}
                        className="bg-blue-600 hover:bg-blue-700 text-white shadow-md"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Criando...
                            </>
                        ) : (
                            <>
                                <Plus className="mr-2 h-4 w-4" />
                                Criar Operação
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
