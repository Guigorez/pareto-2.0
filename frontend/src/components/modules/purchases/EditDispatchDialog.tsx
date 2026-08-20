import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ImportOperation, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';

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
                    <div>
                        <Label>Empresa</Label>
                        <Input
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                            placeholder="Ex: GNH"
                        />
                    </div>
                    <div>
                        <Label>Acessor</Label>
                        <Input
                            value={assessor}
                            onChange={(e) => setAssessor(e.target.value)}
                            placeholder="Ex: Ricardo"
                        />
                    </div>
                    <div>
                        <Label>Porto</Label>
                        <Input
                            value={port}
                            onChange={(e) => setPort(e.target.value)}
                            placeholder="Ex: Navegantes"
                        />
                    </div>
                    <div>
                        <Label>Destino Final</Label>
                        <Input
                            value={destination}
                            onChange={(e) => setDestination(e.target.value)}
                            placeholder="Ex: LisaLog"
                        />
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        variant="secondary"
                        onClick={() => onOpenChange(false)}
                        disabled={isSaving}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={isSaving}
                    >
                        {isSaving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        Salvar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
