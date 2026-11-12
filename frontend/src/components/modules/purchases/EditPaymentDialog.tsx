import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ImportOperation, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { SmartSingleDatePicker } from '@/components/ui/smart-calendar';
import { Loader2 } from 'lucide-react';

interface EditPaymentDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation;
    onUpdate: () => void;
    definitiveCosts?: {
        produtos_pi: number;
        produtos_mold: number;
    } | null;
}

export function EditPaymentDialog({ open, onOpenChange, operation, onUpdate, definitiveCosts }: EditPaymentDialogProps) {
    const [isSaving, setIsSaving] = useState(false);
    
    const [pctP1, setPctP1] = useState('100');
    const [pctP2, setPctP2] = useState('0');
    
    const [dateP1, setDateP1] = useState<Date | undefined>(undefined);
    const [dateP2, setDateP2] = useState<Date | undefined>(undefined);
    const [dateNac, setDateNac] = useState<Date | undefined>(undefined);

    useEffect(() => {
        if (open && operation) {
            setPctP1(operation.financeiro_pct_primeiro?.toString() ?? '100');
            setPctP2(operation.financeiro_pct_segundo?.toString() ?? '0');
            setDateP1(operation.date_primeiro_pagamento ? new Date(operation.date_primeiro_pagamento) : undefined);
            setDateP2(operation.date_segundo_pagamento ? new Date(operation.date_segundo_pagamento) : undefined);
            setDateNac(operation.date_nacionalizacao ? new Date(operation.date_nacionalizacao) : undefined);
        }
    }, [open, operation]);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateOperation(operation.id, {
                financeiro_pct_primeiro: parseFloat(pctP1 || '0'),
                financeiro_pct_segundo: parseFloat(pctP2 || '0'),
                date_primeiro_pagamento: dateP1?.toISOString(),
                date_segundo_pagamento: dateP2?.toISOString(),
                date_nacionalizacao: dateNac?.toISOString(),
            });
            toast.success('Modelo de pagamento atualizado com sucesso');
            onUpdate();
            onOpenChange(false);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar modelo de pagamento');
        } finally {
            setIsSaving(false);
        }
    };
    
    // Quick calculations for display
    const pi = definitiveCosts?.produtos_pi || 0;
    const mold = definitiveCosts?.produtos_mold || 0;
    
    const p1_usd = pi * (parseFloat(pctP1 || '0') / 100);
    const p2_usd = pi * (parseFloat(pctP2 || '0') / 100) + mold;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Modelo de Pagamento</DialogTitle>
                    <DialogDescription>
                        Ajuste as porcentagens e datas para os pagamentos da operação.
                    </DialogDescription>
                </DialogHeader>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 py-4">
                    {/* PRIMEIRO PAGAMENTO */}
                    <div className="flex flex-col gap-4">
                        <div>
                            <h4 className="text-[10px] font-semibold text-muted-foreground tracking-wider uppercase mb-2">Primeiro Pagamento</h4>
                            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                                US$ {p1_usd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                        </div>
                        
                        <div className="flex items-center gap-2">
                            <div className="w-24">
                                <div>
                                    <Label></Label>
                                    <Input
                                        value={pctP1}
                                        onChange={(e) => setPctP1(e.target.value)}
                                        placeholder="Ex: 60"
                                    />
                                </div>
                            </div>
                            <span className="text-xs text-muted-foreground">% da PI</span>
                        </div>
                        
                        <div>
                            <div className="text-xs text-muted-foreground mb-1">Data Prevista</div>
                            <SmartSingleDatePicker value={dateP1} onChange={setDateP1} />
                        </div>
                    </div>

                    {/* SEGUNDO PAGAMENTO */}
                    <div className="flex flex-col gap-4">
                        <div>
                            <h4 className="text-[10px] font-semibold text-muted-foreground tracking-wider uppercase mb-2">Segundo Pagamento</h4>
                            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                                US$ {p2_usd.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                        </div>
                        
                        <div className="flex items-center gap-2">
                            <div className="w-24">
                                <div>
                                    <Label></Label>
                                    <Input
                                        value={pctP2}
                                        onChange={(e) => setPctP2(e.target.value)}
                                        placeholder="Ex: 40"
                                    />
                                </div>
                            </div>
                            <span className="text-xs text-muted-foreground">% da PI + Mold</span>
                        </div>
                        
                        <div>
                            <div className="text-xs text-muted-foreground mb-1">Data Prevista</div>
                            <SmartSingleDatePicker value={dateP2} onChange={setDateP2} />
                        </div>
                    </div>

                    {/* NACIONALIZACAO */}
                    <div className="flex flex-col gap-4">
                        <div>
                            <h4 className="text-[10px] font-semibold text-muted-foreground tracking-wider uppercase mb-2">Nacionalização</h4>
                            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                Diferença
                            </div>
                        </div>
                        
                        <div className="flex items-center h-9">
                            <span className="text-xs text-muted-foreground">Real/Pgto (Cálculo Backend)</span>
                        </div>
                        
                        <div>
                            <div className="text-xs text-muted-foreground mb-1">Data Prevista</div>
                            <SmartSingleDatePicker value={dateNac} onChange={setDateNac} />
                        </div>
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
                        Salvar Alterações
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

