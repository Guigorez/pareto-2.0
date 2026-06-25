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
import { toast } from 'sonner';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '@/components/ui/dialog';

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
        <div className="w-full bg-white rounded-xl overflow-hidden border border-slate-100 shadow-sm">
            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/30">
                <div className="flex items-center gap-4">
                    <h2 className="text-[14px] font-bold tracking-tight text-slate-900 flex items-center gap-2">
                        <Scale size={16} className="text-slate-400" />
                        Gerenciamento de Taxas
                    </h2>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-100">
                        {loading ? '...' : `${ncms.length} NCMs · ${fees.length} FAIXAS`}
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar NCM ou descrição..."
                            className="h-9 pl-9 pr-10 text-[12px] rounded-lg border border-slate-200 outline-none w-[260px] transition-all focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-400"
                        />
                        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-400 group-focus-within:border-slate-300">
                            /
                        </kbd>
                    </div>
                    <button 
                        onClick={openAdd}
                        className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 transition-all shadow-sm flex items-center gap-2 whitespace-nowrap"
                    >
                        <Plus size={14} />
                        Novo NCM
                    </button>
                </div>
            </div>

            {/* Split Layout */}
            <div className="grid grid-cols-12">
                {/* Left: NCM Table (8 cols) */}
                <div className="col-span-12 lg:col-span-8 border-r border-slate-100">
                    <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/30">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Regras de Imposto por NCM</span>
                    </div>

                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-4 py-2.5 border-b border-slate-100 bg-slate-50/20">
                        <div className="col-span-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">NCM</div>
                        <div className="col-span-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Descrição</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">II</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">IPI</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">PIS</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">COFINS</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">ICMS</div>
                        <div className="col-span-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-center">Ações</div>
                    </div>

                    {/* Data Rows */}
                    <div className="max-h-[70vh] overflow-y-auto">
                        {loading ? (
                            <div className="py-20 text-center flex flex-col items-center gap-3">
                                <div className="w-6 h-6 border-2 border-slate-200 border-t-slate-400 rounded-full animate-spin" />
                                <span className="text-[12px] text-slate-400 font-mono">Sincronizando dados...</span>
                            </div>
                        ) : filteredNcms.length === 0 ? (
                            <div className="py-16 text-center text-[12px] text-slate-400 flex flex-col items-center gap-2">
                                <Search size={24} className="text-slate-200 mb-2" />
                                Nenhum NCM encontrado para "{search}"
                            </div>
                        ) : (
                            filteredNcms.map(ncm => (
                                <div
                                    key={ncm.id}
                                    className="grid grid-cols-12 items-center px-4 py-3 border-b border-slate-50 hover:bg-slate-50/50 transition-colors group"
                                >
                                    <div className="col-span-2 text-[13px] font-mono font-bold text-slate-800">
                                        {ncm.ncm_code}
                                    </div>
                                    <div className="col-span-3 text-[12px] text-slate-500 truncate pr-4">
                                        {ncm.description || '-'}
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                        {(ncm.ii_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                        {(ncm.ipi_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                        {(ncm.pis_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                        {(ncm.cofins_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono font-bold text-slate-900">
                                        {(ncm.icms_rate * 100).toFixed(2)}%
                                    </div>
                                    <div className="col-span-2 flex justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button 
                                            onClick={() => openEdit(ncm)}
                                            className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                                            title="Editar taxas"
                                        >
                                            <Edit2 size={14} />
                                        </button>
                                        <button 
                                            onClick={() => openDeleteNcm(ncm.ncm_code)}
                                            className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                            title="Excluir NCM"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Right: SISCOMEX Sidebar (4 cols) */}
                <div className="col-span-12 lg:col-span-4 bg-slate-50/30 flex flex-col">
                    <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/30">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Escala SISCOMEX</span>
                    </div>
                    
                    <div className="p-6 border-b border-slate-100">
                        <div className="space-y-0">
                            {loading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <div key={i} className="h-10 border-b border-slate-100 animate-pulse bg-slate-100/50 mb-1 rounded" />
                                ))
                            ) : fees.length === 0 ? (
                                <div className="py-4 text-[11px] text-slate-400 italic">Nenhuma faixa encontrada.</div>
                            ) : (
                                fees.map(fee => (
                                    <div key={fee.num_ncms} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0 hover:bg-white/50 px-2 -mx-2 rounded transition-colors group">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[12px] font-mono font-bold text-slate-700">{fee.num_ncms}</span>
                                            <span className="text-[11px] text-slate-400 uppercase tracking-tighter">NCM{fee.num_ncms > 1 ? 's' : ''}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[12px] font-mono font-bold text-slate-800">
                                                {fmtBrl(fee.value)}
                                            </span>
                                            <ChevronRight size={12} className="text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Info & Legal */}
                    <div className="p-6 mt-auto">
                        <div className="flex items-center gap-2 mb-3">
                            <Info size={14} className="text-slate-400" />
                            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Referência Legal</h3>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                            Conforme <span className="text-slate-700 font-medium">Portaria ME nº 4.131/2021</span>. 
                            O cálculo considera o número de adições (NCMs únicos) na DI.
                        </p>
                        <div className="mt-4 p-4 rounded-lg border border-slate-100 bg-white shadow-sm space-y-3">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-400 uppercase tracking-tight font-bold">Base (1 NCM)</span>
                                <span className="font-mono font-bold text-slate-800">R$ 214,50</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-400 uppercase tracking-tight font-bold">Base (2 NCMs)</span>
                                <span className="font-mono font-bold text-slate-800">R$ 244,00</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] pt-3 border-t border-slate-50">
                                <span className="text-slate-400 uppercase tracking-tight font-bold">Adicional</span>
                                <div className="text-right">
                                    <span className="font-mono font-bold text-slate-900 block">R$ 23,60</span>
                                    <span className="text-[9px] text-slate-400">por NCM adicional</span>
                                </div>
                            </div>
                        </div>
                        
                        <div className="mt-6 flex items-start gap-3 p-3 bg-slate-900 rounded-lg text-white">
                            <AlertCircle size={16} className="text-slate-400 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Automação Ativa</span>
                                <p className="text-[11px] text-slate-300 leading-tight">
                                    Estes parâmetros são aplicados instantaneamente em todas as simulações de compra.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modal de Cadastro/Edição */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="w-full max-w-[460px] bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden p-0 gap-0">
                    <DialogTitle className="sr-only">
                        {editingNcm ? 'Editar Regras NCM' : 'Novo Registro NCM'}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        {editingNcm ? `Ajustando parâmetros para ${editingNcm.ncm_code}` : 'Configure as taxas padrão para um novo NCM.'}
                    </DialogDescription>
                    
                    {/* Title area — clean, no background */}
                    <div className="px-6 pt-6 pb-4">
                        <h2 className="text-[14px] font-bold tracking-tight text-slate-900">
                            {editingNcm ? 'Editar Regras NCM' : 'Novo Registro NCM'}
                        </h2>
                        <p className="text-[11px] text-slate-400 mt-1">
                            {editingNcm ? `Ajustando parâmetros para ${editingNcm.ncm_code}` : 'Configure as taxas padrão para um novo NCM.'}
                        </p>
                    </div>

                    {/* Divider */}
                    <div className="border-t border-slate-100" />

                    {/* Fields */}
                    <div className="px-6 py-5 space-y-5">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">Código NCM *</label>
                                <input
                                    placeholder="0000.00.00"
                                    value={formData.ncm_code}
                                    onChange={e => setFormData({ ...formData, ncm_code: e.target.value })}
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">Descrição Curta</label>
                                <input
                                    placeholder="Ex: Air Fryer"
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4">
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">II (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.ii_rate) === 0 ? '' : formData.ii_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, ii_rate: e.target.value })} 
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">IPI (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.ipi_rate) === 0 ? '' : formData.ipi_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, ipi_rate: e.target.value })} 
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">PIS (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.pis_rate) === 0 ? '' : formData.pis_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, pis_rate: e.target.value })} 
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">COFINS (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.cofins_rate) === 0 ? '' : formData.cofins_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, cofins_rate: e.target.value })} 
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-200 outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-300 bg-white transition-all font-mono"
                                />
                            </div>
                            <div className="col-span-2">
                                <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-900 mb-2">ICMS (%)</label>
                                <input 
                                    type="number" 
                                    value={Number(formData.icms_rate) === 0 ? '' : formData.icms_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, icms_rate: e.target.value })} 
                                    className="h-9 px-3 w-full text-[12px] rounded-lg border border-slate-400 outline-none focus:border-slate-600 focus:ring-4 focus:ring-slate-100 placeholder:text-slate-300 bg-white transition-all font-mono font-bold text-slate-900"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="border-t border-slate-100" />
                    <div className="flex items-center justify-end gap-3 px-6 py-4">
                        <button 
                            onClick={() => setIsDialogOpen(false)}
                            className="text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button 
                            onClick={handleSaveNcm}
                            className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 transition-all shadow-sm flex items-center gap-2"
                        >
                            {editingNcm ? (
                                <>
                                    <Save size={14} />
                                    Salvar
                                </>
                            ) : (
                                <>
                                    <span className="text-[14px] leading-none">+</span>
                                    Criar NCM
                                </>
                            )}
                        </button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal de Exclusão */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent className="w-full max-w-[400px] bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden p-0 gap-0">
                    <DialogTitle className="sr-only">Confirmar Exclusão</DialogTitle>
                    <DialogDescription className="sr-only">Confirmar exclusão do NCM {ncmToDelete}</DialogDescription>
                    
                    <div className="px-6 pt-6 pb-4">
                        <h2 className="text-[14px] font-bold tracking-tight text-slate-900">
                            Excluir NCM
                        </h2>
                        <p className="text-[11px] text-slate-400 mt-1">
                            Tem certeza que deseja excluir o NCM <span className="font-mono font-bold text-slate-600">{ncmToDelete}</span>? Esta ação não poderá ser desfeita.
                        </p>
                    </div>

                    <div className="border-t border-slate-100" />
                    
                    <div className="flex items-center justify-end gap-3 px-6 py-4">
                        <button 
                            onClick={() => setIsDeleteDialogOpen(false)}
                            className="text-[11px] font-medium text-slate-400 hover:text-slate-700 transition-colors"
                        >
                            Cancelar
                        </button>
                        <button 
                            onClick={handleConfirmDelete}
                            className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-red-600 bg-white border border-slate-200 rounded-lg hover:border-red-600 hover:text-red-700 hover:bg-red-50 transition-all shadow-sm flex items-center gap-2"
                        >
                            <Trash2 size={14} />
                            Excluir
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
