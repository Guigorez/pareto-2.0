'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Search, Trash2, Edit2, Save, X } from 'lucide-react';
import {
    fetchNcms, createNcm, updateNcm, deleteNcm, NcmTax
} from '@/api/purchase';
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger
} from '@/components/ui/dialog';

export default function NcmRulesTab() {
    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [editingNcm, setEditingNcm] = useState<NcmTax | null>(null);

    // Form states
    const [formData, setFormData] = useState({
        ncm_code: '',
        description: '',
        ii_rate: '',
        ipi_rate: '',
        pis_rate: '',
        cofins_rate: '',
        icms_rate: ''
    });

    useEffect(() => {
        loadNcms();
    }, []);

    const loadNcms = async () => {
        try {
            const data = await fetchNcms();
            setNcms(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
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

            setIsAddOpen(false);
            setEditingNcm(null);
            setFormData({ ncm_code: '', description: '', ii_rate: '', ipi_rate: '', pis_rate: '', cofins_rate: '', icms_rate: '' });
            loadNcms();
        } catch (err) {
            console.error("Erro ao salvar NCM:", err);
            toast.error("Erro ao salvar NCM.", {
                description: "Verifique se o código já existe."
            });
        }
    };

    const handleDelete = async (code: string) => {
        if (!confirm(`Deseja excluir as taxas do NCM ${code}?`)) return;
        try {
            await deleteNcm(code);
            loadNcms();
            toast.success("Regra NCM excluída com sucesso.");
        } catch (err) {
            console.error("Erro ao excluir NCM:", err);
            toast.error("Erro ao excluir regra NCM.");
        }
    };

    const openEdit = (ncm: NcmTax) => {
        setEditingNcm(ncm);
        setFormData({
            ncm_code: ncm.ncm_code,
            description: ncm.description || '',
            ii_rate: (ncm.ii_rate * 100).toString(),
            ipi_rate: (ncm.ipi_rate * 100).toString(),
            pis_rate: (ncm.pis_rate * 100).toString(),
            cofins_rate: (ncm.cofins_rate * 100).toString(),
            icms_rate: (ncm.icms_rate * 100).toString()
        });
        setIsAddOpen(true);
    };

    const filteredNcms = ncms.filter(n => n.ncm_code.includes(searchTerm) || n.description?.toLowerCase().includes(searchTerm.toLowerCase()));

    return (
        <div className="space-y-6">
            <Card className="border-slate-200">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center mb-6">
                        <div className="relative w-full md:w-96">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                            <Input
                                placeholder="Buscar NCM ou Descrição..."
                                className="pl-10 h-10"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <Button onClick={() => {
                            setEditingNcm(null);
                            setFormData({ ncm_code: '', description: '', ii_rate: '', ipi_rate: '', pis_rate: '', cofins_rate: '', icms_rate: '' });
                            setIsAddOpen(true);
                        }} className="bg-violet-600 hover:bg-violet-700 w-full md:w-auto">
                            <Plus size={18} className="mr-2" />
                            Novo NCM
                        </Button>
                    </div>

                    <div className="rounded-lg border border-slate-100 overflow-hidden">
                        <Table>
                            <TableHeader className="bg-slate-50">
                                <TableRow>
                                    <TableHead className="w-32">NCM</TableHead>
                                    <TableHead>Descrição</TableHead>
                                    <TableHead className="text-right">II (%)</TableHead>
                                    <TableHead className="text-right">IPI (%)</TableHead>
                                    <TableHead className="text-right">PIS (%)</TableHead>
                                    <TableHead className="text-right">COFINS (%)</TableHead>
                                    <TableHead className="text-right">ICMS (%)</TableHead>
                                    <TableHead className="w-24 text-center">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-400">Carregando...</TableCell></TableRow>
                                ) : filteredNcms.length === 0 ? (
                                    <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-400">Nenhum NCM encontrado.</TableCell></TableRow>
                                ) : (
                                    filteredNcms.map(ncm => (
                                        <TableRow key={ncm.id}>
                                            <TableCell className="font-mono font-bold text-slate-700">{ncm.ncm_code}</TableCell>
                                            <TableCell className="text-slate-500 max-w-xs truncate">{ncm.description || '-'}</TableCell>
                                            <TableCell className="text-right">{(ncm.ii_rate * 100).toFixed(2)}%</TableCell>
                                            <TableCell className="text-right">{(ncm.ipi_rate * 100).toFixed(2)}%</TableCell>
                                            <TableCell className="text-right">{(ncm.pis_rate * 100).toFixed(2)}%</TableCell>
                                            <TableCell className="text-right">{(ncm.cofins_rate * 100).toFixed(2)}%</TableCell>
                                            <TableCell className="text-right text-violet-600 font-bold">{(ncm.icms_rate * 100).toFixed(2)}%</TableCell>
                                            <TableCell className="flex justify-center gap-1">
                                                <Button variant="ghost" size="icon" onClick={() => openEdit(ncm)} className="text-slate-400 hover:text-violet-600 hover:bg-violet-50">
                                                    <Edit2 size={16} />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => handleDelete(ncm.ncm_code)} className="text-slate-400 hover:text-red-600 hover:bg-red-50">
                                                    <Trash2 size={16} />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            {/* Modal de Cadastro/Edição */}
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>{editingNcm ? 'Editar NCM' : 'Novo Cadastro de NCM'}</DialogTitle>
                        <DialogDescription className="sr-only">
                            {editingNcm ? 'Atualize as taxas tributárias deste NCM.' : 'Configure as taxas padrão para um novo código NCM.'}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-6 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <label className="text-right text-xs font-bold uppercase text-slate-500">Código NCM</label>
                            <Input
                                className="col-span-3 font-mono"
                                placeholder="8211.91.00"
                                value={formData.ncm_code}
                                onChange={e => setFormData({ ...formData, ncm_code: e.target.value })}
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <label className="text-right text-xs font-bold uppercase text-slate-500">Descrição</label>
                            <Input
                                className="col-span-3"
                                placeholder="Facas de Cozinha"
                                value={formData.description}
                                onChange={e => setFormData({ ...formData, description: e.target.value })}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-6 pt-2 border-t border-slate-50">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase text-slate-400">II (%)</label>
                                <Input type="number" value={formData.ii_rate} onChange={e => setFormData({ ...formData, ii_rate: e.target.value })} onFocus={(e) => e.target.select()} />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase text-slate-400">IPI (%)</label>
                                <Input type="number" value={formData.ipi_rate} onChange={e => setFormData({ ...formData, ipi_rate: e.target.value })} onFocus={(e) => e.target.select()} />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase text-slate-400">PIS (%)</label>
                                <Input type="number" value={formData.pis_rate} onChange={e => setFormData({ ...formData, pis_rate: e.target.value })} onFocus={(e) => e.target.select()} />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase text-slate-400">COFINS (%)</label>
                                <Input type="number" value={formData.cofins_rate} onChange={e => setFormData({ ...formData, cofins_rate: e.target.value })} onFocus={(e) => e.target.select()} />
                            </div>
                            <div className="space-y-2 col-span-2">
                                <label className="text-[10px] font-bold uppercase text-slate-600">ICMS (%)</label>
                                <Input className="bg-violet-50 border-violet-100" type="number" value={formData.icms_rate} onChange={e => setFormData({ ...formData, icms_rate: e.target.value })} onFocus={(e) => e.target.select()} />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
                        <Button onClick={handleSave} className="bg-violet-600 hover:bg-violet-700">Salvar Alterações</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
