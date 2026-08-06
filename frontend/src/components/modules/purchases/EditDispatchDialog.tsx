import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { ImportOperation, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';

interface EditDispatchDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation | null;
    onSave: (updatedOperation: ImportOperation) => void;
}

export function EditDispatchDialog({
    open,
    onOpenChange,
    operation,
    onSave
}: EditDispatchDialogProps) {
    const [company, setCompany] = useState('');
    const [assessor, setAssessor] = useState('');
    const [port, setPort] = useState('');
    const [destination, setDestination] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (open && operation) {
            setCompany(operation.dispatch_company || '');
            setAssessor(operation.dispatch_assessor || '');
            setPort(operation.dispatch_port || '');
            setDestination(operation.dispatch_destination || '');
        }
    }, [open, operation]);

    const handleSave = async () => {
        if (!operation) return;
        setIsSaving(true);
        try {
            const updated = await updateOperation(operation.id, {
                dispatch_company: company,
                dispatch_assessor: assessor,
                dispatch_port: port,
                dispatch_destination: destination,
            });
            toast.success('Despacho atualizado com sucesso!');
            onSave(updated);
            onOpenChange(false);
        } catch (error) {
            console.error('Error updating dispatch details:', error);
            toast.error('Erro ao salvar as informações de despacho.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Informações de Despacho</DialogTitle>
                    <DialogDescription>
                        Edite as informações de despacho desta operação.
                    </DialogDescription>
                </DialogHeader>
                
                <div className="grid gap-4 py-4">
                    <TextInput
                        label="Empresa"
                        value={company}
                        onChange={(value) => setCompany(value)}
                        placeholder="Ex: GNH"
                    />
                    <TextInput
                        label="Acessor"
                        value={assessor}
                        onChange={(value) => setAssessor(value)}
                        placeholder="Ex: Ricardo"
                    />
                    <TextInput
                        label="Porto"
                        value={port}
                        onChange={(value) => setPort(value)}
                        placeholder="Ex: Navegantes"
                    />
                    <TextInput
                        label="Destino Final"
                        value={destination}
                        onChange={(value) => setDestination(value)}
                        placeholder="Ex: LisaLog"
                    />
                </div>

                <DialogFooter>
                    <AstryxButton
                        variant="secondary"
                        onClick={() => onOpenChange(false)}
                        isDisabled={isSaving}
                        label="Cancelar"
                    />
                    <AstryxButton
                        variant="primary"
                        onClick={handleSave}
                        isLoading={isSaving}
                        label="Salvar"
                    />
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
