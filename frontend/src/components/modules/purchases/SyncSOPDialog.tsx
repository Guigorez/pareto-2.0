"use client"

import React, { useState, useMemo } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogFooter,
    DialogHeader
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ImportOperation, syncOperationsToSOP } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, RefreshCw } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"

interface SyncSOPDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operations: ImportOperation[];
}

export function SyncSOPDialog({ open, onOpenChange, operations }: SyncSOPDialogProps) {
    const [loading, setLoading] = useState(false);
    const [mode, setMode] = useState<'overwrite' | 'add'>('overwrite');

    const { validOperations, invalidOperations } = useMemo(() => {
        const activeOps = operations.filter(op => op.status !== 'entregue' && op.status !== 'finalizada');
        const valid = activeOps.filter(op => op.date_entregue);
        const invalid = activeOps.filter(op => !op.date_entregue);
        return { validOperations: valid, invalidOperations: invalid };
    }, [operations]);

    const handleSync = async () => {
        if (validOperations.length === 0) {
            toast.error("Nenhuma operação válida para sincronizar");
            return;
        }

        setLoading(true);
        try {
            const opIds = validOperations.map(op => op.id);
            const result = await syncOperationsToSOP(opIds, mode);
            
            toast.success(`${result.synced.length} metas sincronizadas com sucesso!`);
            if (result.skipped && result.skipped.length > 0) {
                toast.warning(`${result.skipped.length} itens ignorados (sem SKU ou erro de data)`);
            }
            onOpenChange(false);
        } catch (error) {
            console.error(error);
            toast.error("Erro ao sincronizar com SOP");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <RefreshCw className="w-5 h-5" />
                        Sincronizar com S&OP
                    </DialogTitle>
                    <DialogDescription>
                        Envie os volumes das operações ativas para o planejamento Mestre (S&OP).
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4 space-y-6">
                    <div className="space-y-3">
                        <h4 className="text-sm font-semibold text-foreground">Modo de Sincronização</h4>
                        <RadioGroup value={mode} onValueChange={(v) => setMode(v as 'overwrite' | 'add')}>
                            <div className="flex items-center space-x-2">
                                <RadioGroupItem value="overwrite" id="r1" />
                                <Label htmlFor="r1" className="text-sm font-normal">
                                    <strong className="text-foreground block">Sobrescrever planejamento</strong>
                                    <span className="text-muted-foreground">Substitui as quantidades no S&OP pelos valores atuais das operações.</span>
                                </Label>
                            </div>
                            <div className="flex items-center space-x-2 mt-2">
                                <RadioGroupItem value="add" id="r2" />
                                <Label htmlFor="r2" className="text-sm font-normal">
                                    <strong className="text-foreground block">Somar ao planejamento</strong>
                                    <span className="text-muted-foreground">Adiciona as quantidades das operações aos valores já existentes no S&OP.</span>
                                </Label>
                            </div>
                        </RadioGroup>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="border border-emerald-200/70 dark:border-emerald-800/40 rounded-md p-3 bg-emerald-50/50 dark:bg-emerald-950/30">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-2">
                                Prontas para Sync ({validOperations.length})
                            </h4>
                            <ScrollArea className="h-32">
                                <ul className="space-y-1">
                                    {validOperations.length === 0 && (
                                        <li className="text-xs text-muted-foreground italic">Nenhuma operação com Data de Entrega.</li>
                                    )}
                                    {validOperations.map(op => (
                                        <li key={op.id} className="text-xs text-emerald-900 dark:text-emerald-100 flex justify-between">
                                            <span className="truncate pr-2">{op.name}</span>
                                            <span className="text-emerald-600/70 dark:text-emerald-400/80 shrink-0 font-mono">
                                                {new Date(op.date_entregue!).toLocaleDateString('pt-BR')}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </ScrollArea>
                        </div>
                        
                        <div className="border rounded-md p-3 bg-rose-50/50 dark:bg-rose-950/30 border-rose-200/70 dark:border-rose-800/40">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300 mb-2 flex justify-between items-center">
                                <span>Ignoradas ({invalidOperations.length})</span>
                            </h4>
                            <ScrollArea className="h-32">
                                <ul className="space-y-1">
                                    {invalidOperations.length === 0 && (
                                        <li className="text-xs text-muted-foreground italic">Nenhuma operação ignorada.</li>
                                    )}
                                    {invalidOperations.map(op => (
                                        <li key={op.id} className="text-xs text-rose-900 dark:text-rose-100">
                                            {op.name} <span className="text-rose-500 dark:text-rose-400 italic">- Sem Data Entrega</span>
                                        </li>
                                    ))}
                                </ul>
                            </ScrollArea>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading} className="max-sm:h-10">
                        Cancelar
                    </Button>
                    <Button onClick={handleSync} disabled={loading || validOperations.length === 0} className="max-sm:h-10 bg-emerald-600 hover:bg-emerald-700">
                        {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                        Sincronizar {validOperations.length} Operações
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
