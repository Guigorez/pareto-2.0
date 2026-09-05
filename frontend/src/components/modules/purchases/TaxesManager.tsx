'use client';

import React, { useState, useEffect } from 'react';
import { 
    Search, Plus, Edit2, Trash2, Scale, 
    Info, AlertCircle, Save, X, ChevronRight
} from 'lucide-react';
import { 
    fetchNcms, createNcm, updateNcm, deleteNcm, 
    fetchSiscomexFees, NcmTax, SiscomexTax 
} from '@/api/purchase';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { DataTableShell } from '@/components/layout/page';
import { TagBadge } from '@/components/ui/tag-badge';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

/**
 * TaxesManager
 * 
 * High-density, achromatic "Split Panel" layout for managing NCMs and SISCOMEX fees.
 * Replaces the legacy Tabs structure.
 */
export default function TaxesManager() {
    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [fees, setFees] = useState<SiscomexTax[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    
    // NCM Form State
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingNcm, setEditingNcm] = useState<NcmTax | null>(null);
    const [formData, setFormData] = useState({
        ncm_code: '',
        description: '',
        ii_rate: '',
        ipi_rate: '',
        pis_rate: '',
        cofins_rate: '',
        icms_rate: ''
    });

    // Delete Modal State
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [ncmToDelete, setNcmToDelete] = useState<string | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [ncmsData, feesData] = await Promise.all([
                fetchNcms(),
                fetchSiscomexFees()
            ]);
            setNcms(ncmsData);
            setFees(feesData);
        } catch (err) {
            console.error("Erro ao carregar dados de taxas:", err);
            toast.error("Erro ao carregar dados.");
        } finally {
            setLoading(false);
        }
    };

    const handleSaveNcm = async () => {
        try {
            const dataToSave = {
                ncm_code: formData.ncm_code,
                description: formData.description,
                ii_rate: Number(formData.ii_rate) / 100,
                ipi_rate: Number(formData.ipi_rate) / 100,
                pis_rate: Number(formData.pis_rate) / 100,
                cofins_rate: Number(formData.cofins_rate) / 100,
                icms_rate: Number(formData.icms_rate) / 100
            };

            if (editingNcm) {
                await updateNcm(editingNcm.ncm_code, dataToSave);
                toast.success("NCM atualizado com sucesso!");
            } else {
                await createNcm(dataToSave);
                toast.success("NCM adicionado com sucesso!");
            }

            setIsDialogOpen(false);
            loadData();
        } catch (err) {
            console.error("Erro ao salvar NCM:", err);
            toast.error("Erro ao salvar NCM.");
        }
    };

    const openDeleteNcm = (code: string) => {
        setNcmToDelete(code);
        setIsDeleteDialogOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!ncmToDelete) return;
        try {
            await deleteNcm(ncmToDelete);
            toast.success("NCM excluído.");
            loadData();
            setIsDeleteDialogOpen(false);
            setNcmToDelete(null);
        } catch (err) {
            console.error("Erro ao excluir NCM:", err);
            toast.error("Erro ao excluir NCM.");
        }
    };

    const openEdit = (ncm: NcmTax) => {
        setEditingNcm(ncm);
        setFormData({
            ncm_code: ncm.ncm_code,
            description: ncm.description || '',
            ii_rate: (ncm.ii_rate * 100).toFixed(2),
            ipi_rate: (ncm.ipi_rate * 100).toFixed(2),
            pis_rate: (ncm.pis_rate * 100).toFixed(2),
            cofins_rate: (ncm.cofins_rate * 100).toFixed(2),
            icms_rate: (ncm.icms_rate * 100).toFixed(2)
        });
        setIsDialogOpen(true);
    };

    const openAdd = () => {
        setEditingNcm(null);
        setFormData({
            ncm_code: '',
            description: '',
            ii_rate: '0',
            ipi_rate: '0',
            pis_rate: '0',
            cofins_rate: '0',
            icms_rate: '0'
        });
        setIsDialogOpen(true);
    };

    const filteredNcms = ncms.filter(n => 
        n.ncm_code.includes(search) || 
        (n.description?.toLowerCase().includes(search.toLowerCase()))
    );

    const fmtBrl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

    return (
        <>
        <DataTableShell
            title={
                <span className="flex items-center gap-2">
                    <Scale className="size-4 text-muted-foreground" />
                    Impostos por NCM
                </span>
            }
            count={
                <TagBadge color="#64748b" className="font-mono font-medium">
                    {loading ? 'Carregando' : `${ncms.length} NCMs · ${fees.length} faixas`}
                </TagBadge>
            }
            toolbar={
                <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Buscar NCM ou descrição..."
                            className="h-11 w-full pl-8 pr-8 text-sm sm:h-10 sm:text-xs"
                        />
                        {search && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setSearch('')}
                                className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground"
                                aria-label="Limpar busca"
                            >
                                <X />
                            </Button>
                        )}
                    </div>
                    <Button type="button" size="action" onClick={openAdd} className="w-full sm:w-auto">
                        <Plus />
                        Novo NCM
                    </Button>
                </div>
            }
        >

            {/* Split Layout */}
            <div className="grid min-w-[760px] grid-cols-12">
                {/* Left: NCM Table (8 cols) */}
                <div className="col-span-8 border-r border-border">
                    <div className="px-4 py-2.5 border-b border-border bg-muted/20">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Regras de imposto por NCM</span>
                    </div>

                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-4 py-2.5 border-b border-border bg-muted/10">
                        <div className="col-span-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">NCM</div>
                        <div className="col-span-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Descrição</div>
                        <div className="col-span-1 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">II</div>
                        <div className="col-span-1 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">IPI</div>
                        <div className="col-span-1 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">PIS</div>
                        <div className="col-span-1 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">COFINS</div>
                        <div className="col-span-1 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">ICMS</div>
                        <div className="col-span-2 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Ações</div>
                    </div>

                    {/* Data Rows */}
                    <div className="max-h-[70vh] overflow-y-auto">
                        {loading ? (
                            <div className="py-20 text-center flex flex-col items-center gap-3">
                                <div className="size-6 animate-spin rounded-full border-2 border-muted border-t-muted-foreground" />
                                <span className="font-mono text-xs text-muted-foreground">Sincronizando dados...</span>
                            </div>
                        ) : filteredNcms.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 py-16 text-center text-xs text-muted-foreground">
                                <Search size={24} className="mb-2 text-muted-foreground/40" />
                                Nenhum NCM encontrado para "{search}"
                            </div>
                        ) : (
                            filteredNcms.map(ncm => (
                                <div
                                    key={ncm.id}
                                    className="group grid grid-cols-12 items-center border-b border-border px-4 py-3 transition-colors hover:bg-muted/30"
                                >
                                    <div className="col-span-2">
                                        <TagBadge color="#64748b" className="font-mono font-medium">
                                            {ncm.ncm_code}
                                        </TagBadge>
                                    </div>
                                    <div className="col-span-3 truncate pr-4 text-xs text-muted-foreground">
                                        {ncm.description || '-'}
                                    </div>
                                    <div className="col-span-1 text-right font-mono text-xs tabular-nums text-muted-foreground">
                                        {(ncm.ii_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right font-mono text-xs tabular-nums text-muted-foreground">
                                        {(ncm.ipi_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right font-mono text-xs tabular-nums text-muted-foreground">
                                        {(ncm.pis_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right font-mono text-xs tabular-nums text-muted-foreground">
                                        {(ncm.cofins_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right font-mono text-xs font-semibold tabular-nums text-foreground">
                                        {(ncm.icms_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-2 flex justify-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-xs"
                                            onClick={() => openEdit(ncm)}
                                            className="text-muted-foreground"
                                            title="Editar taxas"
                                        >
                                            <Edit2 />
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-xs"
                                            onClick={() => openDeleteNcm(ncm.ncm_code)}
                                            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                            title="Excluir NCM"
                                        >
                                            <Trash2 />
                                        </Button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Right: SISCOMEX Sidebar (4 cols) */}
                <aside className="col-span-4 flex flex-col bg-muted/10">
                    <div className="border-b border-border bg-muted/20 px-4 py-2.5">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Escala SISCOMEX</span>
                    </div>
                    
                    <div className="border-b border-border p-4">
                        <div className="space-y-0">
                            {loading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <div key={i} className="mb-1 h-10 animate-pulse rounded-md border-b border-border bg-muted/40" />
                                ))
                            ) : fees.length === 0 ? (
                                <div className="py-4 text-xs italic text-muted-foreground">Nenhuma faixa encontrada.</div>
                            ) : (
                                fees.map(fee => (
                                    <div key={fee.num_ncms} className="group -mx-1 flex items-center justify-between rounded-md border-b border-border px-1 py-2 last:border-0 transition-colors hover:bg-card">
                                        <div className="flex items-center gap-2">
                                            <TagBadge color="#64748b" className="font-mono">{fee.num_ncms}</TagBadge>
                                            <span className="text-[11px] uppercase tracking-tight text-muted-foreground">NCM{fee.num_ncms > 1 ? 's' : ''}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                                {fmtBrl(fee.value)}
                                            </span>
                                            <ChevronRight size={12} className="text-muted-foreground/50 opacity-0 transition-opacity group-hover:opacity-100" />
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Info & Legal */}
                    <div className="mt-auto p-4">
                        <div className="mb-3 flex items-center gap-2">
                            <Info size={14} className="text-muted-foreground" />
                            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Referência legal</h3>
                        </div>
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Conforme <span className="font-medium text-foreground">Portaria ME nº 4.131/2021</span>.
                            O cálculo considera o número de adições (NCMs únicos) na DI.
                        </p>
                        <div className="mt-4 space-y-3 rounded-lg border border-border bg-card p-4 shadow-2xs">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-medium uppercase tracking-tight text-muted-foreground">Base (1 NCM)</span>
                                <span className="font-mono font-semibold tabular-nums text-foreground">R$ 214,50</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-medium uppercase tracking-tight text-muted-foreground">Base (2 NCMs)</span>
                                <span className="font-mono font-semibold tabular-nums text-foreground">R$ 244,00</span>
                            </div>
                            <div className="flex items-center justify-between border-t border-border pt-3 text-[11px]">
                                <span className="font-medium uppercase tracking-tight text-muted-foreground">Adicional</span>
                                <div className="text-right">
                                    <span className="block font-mono font-semibold tabular-nums text-foreground">R$ 23,60</span>
                                    <span className="text-[9px] text-muted-foreground">por NCM adicional</span>
                                </div>
                            </div>
                        </div>
                        
                        <div className="mt-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-amber-950">
                            <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-700" />
                            <div className="space-y-1">
                                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-800">Automação ativa</span>
                                <p className="text-[11px] leading-tight text-amber-900/80">
                                    Estes parâmetros são aplicados instantaneamente em todas as simulações de compra.
                                </p>
                            </div>
                        </div>
                    </div>
                </aside>
            </div>

        </DataTableShell>
            {/* Modal de Cadastro/Edição */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="w-full max-w-[460px] overflow-hidden gap-0 rounded-lg border-border bg-card p-0 shadow-lg">
                    <DialogTitle className="sr-only">
                        {editingNcm ? 'Editar Regras NCM' : 'Novo Registro NCM'}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        {editingNcm ? `Ajustando parâmetros para ${editingNcm.ncm_code}` : 'Configure as taxas padrão para um novo NCM.'}
                    </DialogDescription>
                    
                    {/* Title area — clean, no background */}
                    <div className="px-6 pt-6 pb-4">
                        <h2 className="text-sm font-semibold tracking-tight text-foreground">
                            {editingNcm ? 'Editar Regras NCM' : 'Novo Registro NCM'}
                        </h2>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            {editingNcm ? `Ajustando parâmetros para ${editingNcm.ncm_code}` : 'Configure as taxas padrão para um novo NCM.'}
                        </p>
                    </div>

                    {/* Divider */}
                    <div className="border-t border-border" />

                    {/* Fields */}
                    <div className="px-6 py-5 space-y-5">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Código NCM *</label>
                                <input
                                    placeholder="0000.00.00"
                                    value={formData.ncm_code}
                                    onChange={e => setFormData({ ...formData, ncm_code: e.target.value })}
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                            <div>
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Descrição curta</label>
                                <input
                                    placeholder="Ex: Air Fryer"
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">II (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.ii_rate) === 0 ? '' : formData.ii_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, ii_rate: e.target.value })} 
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                            <div>
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">IPI (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.ipi_rate) === 0 ? '' : formData.ipi_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, ipi_rate: e.target.value })} 
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                            <div>
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">PIS (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.pis_rate) === 0 ? '' : formData.pis_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, pis_rate: e.target.value })} 
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                            <div>
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">COFINS (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.cofins_rate) === 0 ? '' : formData.cofins_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, cofins_rate: e.target.value })} 
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                            <div className="col-span-2">
                                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-foreground">ICMS (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.icms_rate) === 0 ? '' : formData.icms_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, icms_rate: e.target.value })} 
                                    className="h-11 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm font-semibold text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 sm:h-10 sm:text-xs"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="border-t border-border" />
                    <div className="flex items-center justify-end gap-3 px-6 py-4">
                        <Button
                            type="button"
                            variant="ghost"
                            size="action"
                            onClick={() => setIsDialogOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={handleSaveNcm}
                        >
                            {editingNcm ? (
                                <>
                                    <Save />
                                    Salvar
                                </>
                            ) : (
                                <>
                                    <span className="text-[14px] leading-none">+</span>
                                    Criar NCM
                                </>
                            )}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal de Exclusão */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent className="w-full max-w-[400px] overflow-hidden gap-0 rounded-lg border-border bg-card p-0 shadow-lg">
                    <DialogTitle className="sr-only">Confirmar Exclusão</DialogTitle>
                    <DialogDescription className="sr-only">Confirmar exclusão do NCM {ncmToDelete}</DialogDescription>
                    
                    <div className="px-6 pt-6 pb-4">
                        <h2 className="text-sm font-semibold tracking-tight text-foreground">
                            Excluir NCM
                        </h2>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Tem certeza que deseja excluir o NCM <span className="font-mono font-semibold text-foreground">{ncmToDelete}</span>? Esta ação não poderá ser desfeita.
                        </p>
                    </div>

                    <div className="border-t border-border" />
                    
                    <div className="flex items-center justify-end gap-3 px-6 py-4">
                        <Button
                            type="button"
                            variant="ghost"
                            size="action"
                            onClick={() => setIsDeleteDialogOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            size="action"
                            onClick={handleConfirmDelete}
                        >
                            <Trash2 />
                            Excluir
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
