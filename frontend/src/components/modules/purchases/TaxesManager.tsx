'use client';

import React, { useState, useEffect, useId } from 'react';
import { 
    Search, Plus, Edit2, Trash2, Scale, 
    Info, Calculator, Save, X, FileText, ArrowRight
} from 'lucide-react';
import { 
    fetchNcms, createNcm, updateNcm, deleteNcm, 
    NcmTax 
} from '@/api/purchase';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { DataTableShell } from '@/components/layout/page';
import { TagBadge } from '@/components/ui/tag-badge';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useUserContext } from '@/context/UserContext';

/**
 * Portaria ME nº 4.131/2021 - Regra oficial de cálculo da Taxa Siscomex
 */
function calculateSiscomexFee(numNcms: number): number {
    if (numNcms <= 0) return 0;
    if (numNcms === 1) return 214.50;
    if (numNcms === 2) return 246.00;
    return 246.00 + ((numNcms - 2) * 31.50);
}

const SISCOMEX_LEGAL_TIERS = [
    { tier: '1ª Adição (Base DI)', fee: 'R$ 214,50', rule: 'Valor fixo inicial' },
    { tier: '2ª Adição', fee: 'R$ 246,00', rule: '+ R$ 31,50 na 2ª adição' },
    { tier: '3ª a 5ª Adição', fee: '+ R$ 25,20 / adição', rule: 'Faixa com desconto de volume' },
    { tier: '6ª a 10ª Adição', fee: '+ R$ 18,90 / adição', rule: 'Faixa intermediária' },
    { tier: '11ª a 20ª Adição', fee: '+ R$ 12,60 / adição', rule: 'Faixa com alta redução' },
    { tier: '21ª a 50ª Adição', fee: '+ R$ 6,30 / adição', rule: 'Grandes declarações' },
    { tier: 'A partir da 51ª Adição', fee: '+ R$ 3,15 / adição', rule: 'Taxa marginal mínima' },
];

/**
 * TaxesManager
 * 
 * Gestão de regras tributárias por NCM (II, IPI, PIS, COFINS, ICMS)
 * e referência / mini-calculadora interativa da Taxa SISCOMEX.
 */
export default function TaxesManager() {
    const searchInputId = useId();
    const simInputId = useId();
    const ncmCodeInputId = useId();
    const ncmDescInputId = useId();
    const ncmIiInputId = useId();
    const ncmIpiInputId = useId();
    const ncmPisInputId = useId();
    const ncmCofinsInputId = useId();
    const ncmIcmsInputId = useId();

    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    
    // Siscomex Interactive Simulator State
    const [simulatedAdditions, setSimulatedAdditions] = useState<number>(3);
    const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);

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

    const { activeCompanySlug } = useUserContext();

    useEffect(() => {
        loadData();
    }, [activeCompanySlug]);

    const loadData = async () => {
        setLoading(true);
        try {
            const ncmsData = await fetchNcms();
            setNcms(ncmsData || []);
        } catch (err) {
            console.error("Erro ao carregar dados de NCM:", err);
            toast.error("Erro ao carregar dados de NCM.");
        } finally {
            setLoading(false);
        }
    };

    const handleSaveNcm = async () => {
        const cleanCode = formData.ncm_code.trim();
        if (!cleanCode) {
            toast.error("Informe o código NCM.");
            return;
        }

        try {
            const dataToSave = {
                ncm_code: cleanCode,
                description: formData.description.trim(),
                ii_rate: Number(formData.ii_rate) / 100,
                ipi_rate: Number(formData.ipi_rate) / 100,
                pis_rate: Number(formData.pis_rate) / 100,
                cofins_rate: Number(formData.cofins_rate) / 100,
                icms_rate: Number(formData.icms_rate) / 100
            };

            if (editingNcm) {
                await updateNcm(editingNcm.ncm_code, dataToSave);
                toast.success(
                    editingNcm.ncm_code !== cleanCode
                        ? `NCM alterado de ${editingNcm.ncm_code} para ${cleanCode} com sucesso!`
                        : "NCM atualizado com sucesso!"
                );
            } else {
                await createNcm(dataToSave);
                toast.success("NCM adicionado com sucesso!");
            }

            setIsDialogOpen(false);
            loadData();
        } catch (err: any) {
            console.error("Erro ao salvar NCM:", err);
            const detailMsg = err?.response?.data?.detail;
            toast.error(typeof detailMsg === "string" ? detailMsg : "Erro ao salvar NCM.");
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
            toast.success("NCM excluído com sucesso.");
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

    const calculatedSiscomex = calculateSiscomexFee(Math.max(1, simulatedAdditions || 1));

    return (
        <div className="space-y-6">
            {/* Card Superior: Referência SISCOMEX & Mini-Simulador */}
            <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1.5 max-w-xl">
                        <div className="flex items-center gap-2">
                            <Scale className="size-4 text-primary" />
                            <h2 className="text-sm font-semibold tracking-tight text-foreground">
                                Taxa de Utilização SISCOMEX
                            </h2>
                            <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                                Portaria ME nº 4.131/2021
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            A taxa é cobrada pelo governo por Declaração de Importação (DI/Duimp) e calculada 
                            automaticamente pelo número de adições (NCMs únicos). O Pareto rateia essa despesa no 
                            custo landed de cada item da operação.
                        </p>
                    </div>

                    {/* Mini-Simulador Interativo */}
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/80 bg-muted/20 p-3">
                        <div className="flex items-center gap-2">
                            <Calculator className="size-4 text-muted-foreground" />
                            <label htmlFor={simInputId} className="text-xs font-medium text-foreground">
                                Simular adições na DI:
                            </label>
                            <Input
                                id={simInputId}
                                type="number"
                                min={1}
                                max={200}
                                value={simulatedAdditions}
                                onChange={(e) => setSimulatedAdditions(Math.max(1, parseInt(e.target.value, 10) || 1))}
                                className="h-8 w-16 text-center font-mono text-xs"
                            />
                        </div>

                        <ArrowRight className="size-3.5 text-muted-foreground hidden sm:block" />

                        <div className="flex items-center gap-2 bg-background px-3 py-1.5 rounded-md border border-border">
                            <span className="text-[11px] text-muted-foreground">Taxa estimada:</span>
                            <span className="font-mono text-xs font-bold text-foreground">
                                {fmtBrl(calculatedSiscomex)}
                            </span>
                        </div>

                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsLegalModalOpen(true)}
                            className="h-8 text-xs text-muted-foreground hover:text-foreground"
                        >
                            <FileText className="size-3.5 mr-1" />
                            Ver faixas legais
                        </Button>
                    </div>
                </div>
            </div>

            {/* Tabela Principal: Impostos por NCM */}
            <DataTableShell
                title={
                    <span className="flex items-center gap-2">
                        <Scale className="size-4 text-muted-foreground" />
                        Alíquotas de Importação por NCM
                    </span>
                }
                count={
                    <TagBadge color="#64748b" className="font-mono font-medium">
                        {loading ? 'Carregando...' : `${ncms.length} NCMs cadastrados`}
                    </TagBadge>
                }
                toolbar={
                    <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="relative w-full sm:max-w-sm">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                id={searchInputId}
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Buscar código NCM ou descrição..."
                                className="h-8 w-full pl-8 pr-8 text-xs"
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
                        <Button type="button" size="sm" onClick={openAdd} className="h-8 w-full sm:w-auto">
                            <Plus className="size-3.5 mr-1.5" />
                            Novo NCM
                        </Button>
                    </div>
                }
            >
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-border bg-muted/20 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                <th className="py-3 px-4">Código NCM</th>
                                <th className="py-3 px-4">Descrição Comercial</th>
                                <th className="py-3 px-3 text-right">II</th>
                                <th className="py-3 px-3 text-right">IPI</th>
                                <th className="py-3 px-3 text-right">PIS</th>
                                <th className="py-3 px-3 text-right">COFINS</th>
                                <th className="py-3 px-3 text-right">ICMS</th>
                                <th className="py-3 px-3 text-right">Carga Fed.</th>
                                <th className="py-3 px-4 text-center">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-xs">
                            {loading ? (
                                <tr>
                                    <td colSpan={9} className="py-16 text-center">
                                        <div className="flex flex-col items-center gap-2">
                                            <div className="size-5 animate-spin rounded-full border-2 border-muted border-t-muted-foreground" />
                                            <span className="font-mono text-xs text-muted-foreground">Carregando alíquotas...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredNcms.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="py-16 text-center text-muted-foreground">
                                        <div className="flex flex-col items-center gap-2">
                                            <Search className="size-6 text-muted-foreground/30" />
                                            <span>Nenhum NCM encontrado para &ldquo;{search}&rdquo;.</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredNcms.map(ncm => {
                                    const federalTaxSum = (ncm.ii_rate + ncm.ipi_rate + ncm.pis_rate + ncm.cofins_rate) * 100;
                                    return (
                                        <tr key={ncm.id} className="group hover:bg-muted/30 transition-colors">
                                            <td className="py-3 px-4">
                                                <TagBadge color="#475569" className="font-mono font-medium">
                                                    {ncm.ncm_code}
                                                </TagBadge>
                                            </td>
                                            <td className="py-3 px-4 font-medium text-foreground">
                                                {ncm.description || '—'}
                                            </td>
                                            <td className="py-3 px-3 text-right font-mono tabular-nums text-muted-foreground">
                                                {(ncm.ii_rate * 100).toFixed(2)}%
                                            </td>
                                            <td className="py-3 px-3 text-right font-mono tabular-nums text-muted-foreground">
                                                {(ncm.ipi_rate * 100).toFixed(2)}%
                                            </td>
                                            <td className="py-3 px-3 text-right font-mono tabular-nums text-muted-foreground">
                                                {(ncm.pis_rate * 100).toFixed(2)}%
                                            </td>
                                            <td className="py-3 px-3 text-right font-mono tabular-nums text-muted-foreground">
                                                {(ncm.cofins_rate * 100).toFixed(2)}%
                                            </td>
                                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-foreground">
                                                {(ncm.icms_rate * 100).toFixed(2)}%
                                            </td>
                                            <td className="py-3 px-3 text-right font-mono tabular-nums text-muted-foreground">
                                                <span className="rounded bg-muted/60 px-1.5 py-0.5 text-[11px]">
                                                    {federalTaxSum.toFixed(2)}%
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openEdit(ncm)}
                                                        className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                                        title="Editar alíquotas"
                                                    >
                                                        <Edit2 className="size-3.5" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => openDeleteNcm(ncm.ncm_code)}
                                                        className="h-8 w-8 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                        title="Excluir NCM"
                                                    >
                                                        <Trash2 className="size-3.5" />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </DataTableShell>

            {/* Modal: Tabela de Faixas Legais da Portaria ME nº 4.131/2021 */}
            <Dialog open={isLegalModalOpen} onOpenChange={setIsLegalModalOpen}>
                <DialogContent className="w-full max-w-lg overflow-hidden gap-0 rounded-xl border-border bg-card p-0 shadow-xl">
                    <DialogTitle className="sr-only">Escala Oficial Taxa Siscomex</DialogTitle>
                    <DialogDescription className="sr-only">Tabela de faixas oficiais da Portaria ME 4.131/2021</DialogDescription>
                    
                    <div className="p-6 border-b border-border">
                        <div className="flex items-center gap-2">
                            <Scale className="size-4 text-primary" />
                            <h2 className="text-sm font-semibold tracking-tight text-foreground">
                                Tabela Oficial da Taxa SISCOMEX
                            </h2>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Critérios de cálculo estabelecidos pela Portaria ME nº 4.131/2021 para registro de DI/Duimp.
                        </p>
                    </div>

                    <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                        <table className="w-full text-xs text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border bg-muted/20 text-[10px] uppercase font-semibold text-muted-foreground">
                                    <th className="py-2.5 px-3">Faixa de Adições</th>
                                    <th className="py-2.5 px-3">Valor / Acréscimo</th>
                                    <th className="py-2.5 px-3">Observação</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {SISCOMEX_LEGAL_TIERS.map((tier, idx) => (
                                    <tr key={idx} className="hover:bg-muted/10">
                                        <td className="py-2.5 px-3 font-medium text-foreground">{tier.tier}</td>
                                        <td className="py-2.5 px-3 font-mono text-foreground font-semibold">{tier.fee}</td>
                                        <td className="py-2.5 px-3 text-muted-foreground text-[11px]">{tier.rule}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        <div className="rounded-lg border border-border bg-muted/20 p-3.5 text-xs text-muted-foreground leading-relaxed flex items-start gap-2.5">
                            <Info className="size-4 shrink-0 text-muted-foreground mt-0.5" />
                            <span>
                                No Pareto, o valor exato é recalculado dinamicamente para cada operação com base na 
                                contagem de itens/adições ativas, garantindo apuração precisa do custo unitário.
                            </span>
                        </div>
                    </div>

                    <div className="border-t border-border p-4 flex justify-end">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setIsLegalModalOpen(false)}
                        >
                            Fechar
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal: Cadastro / Edição de NCM */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="w-full max-w-[460px] overflow-hidden gap-0 rounded-xl border-border bg-card p-0 shadow-xl">
                    <DialogTitle className="sr-only">
                        {editingNcm ? 'Editar NCM e Alíquotas' : 'Novo Registro NCM'}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        {editingNcm ? `Ajustando código e alíquotas para ${editingNcm.ncm_code}` : 'Configure o código e as alíquotas para um novo NCM.'}
                    </DialogDescription>
                    
                    <div className="px-6 pt-6 pb-4">
                        <h2 className="text-sm font-semibold tracking-tight text-foreground">
                            {editingNcm ? 'Editar NCM e Alíquotas' : 'Novo Registro NCM'}
                        </h2>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {editingNcm ? `Ajustando código e alíquotas para ${editingNcm.ncm_code}` : 'Configure o código e as alíquotas padrão para um novo NCM.'}
                        </p>
                    </div>

                    <div className="border-t border-border" />

                    <div className="px-6 py-5 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label htmlFor={ncmCodeInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                    Código NCM *
                                </label>
                                <Input
                                    id={ncmCodeInputId}
                                    placeholder="Ex: 8516.79.20 ou 85167920"
                                    value={formData.ncm_code}
                                    onChange={e => setFormData({ ...formData, ncm_code: e.target.value })}
                                    className="font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label htmlFor={ncmDescInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                    Descrição Curta
                                </label>
                                <Input
                                    id={ncmDescInputId}
                                    placeholder="Ex: Air Fryer"
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    className="text-xs"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 pt-2">
                            <div>
                                <label htmlFor={ncmIiInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                    II (%)
                                </label>
                                <Input 
                                    id={ncmIiInputId}
                                    type="number" 
                                    step="0.01"
                                    value={Number(formData.ii_rate) === 0 ? '' : formData.ii_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, ii_rate: e.target.value })} 
                                    className="font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label htmlFor={ncmIpiInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                    IPI (%)
                                </label>
                                <Input 
                                    id={ncmIpiInputId}
                                    type="number" 
                                    step="0.01"
                                    value={Number(formData.ipi_rate) === 0 ? '' : formData.ipi_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, ipi_rate: e.target.value })} 
                                    className="font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label htmlFor={ncmPisInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                    PIS (%)
                                </label>
                                <Input 
                                    id={ncmPisInputId}
                                    type="number" 
                                    step="0.01"
                                    value={Number(formData.pis_rate) === 0 ? '' : formData.pis_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, pis_rate: e.target.value })} 
                                    className="font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label htmlFor={ncmCofinsInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                                    COFINS (%)
                                </label>
                                <Input 
                                    id={ncmCofinsInputId}
                                    type="number" 
                                    step="0.01"
                                    value={Number(formData.cofins_rate) === 0 ? '' : formData.cofins_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, cofins_rate: e.target.value })} 
                                    className="font-mono text-xs"
                                />
                            </div>
                            <div className="col-span-2">
                                <label htmlFor={ncmIcmsInputId} className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-foreground">
                                    ICMS (%)
                                </label>
                                <Input 
                                    id={ncmIcmsInputId}
                                    type="number" 
                                    step="0.01"
                                    value={Number(formData.icms_rate) === 0 ? '' : formData.icms_rate} 
                                    placeholder="0"
                                    onChange={e => setFormData({ ...formData, icms_rate: e.target.value })} 
                                    className="font-mono text-xs font-semibold"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-border px-6 py-4 flex items-center justify-end gap-2 bg-muted/10">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsDialogOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={handleSaveNcm}
                        >
                            {editingNcm ? (
                                <>
                                    <Save className="size-3.5 mr-1.5" />
                                    Salvar Alterações
                                </>
                            ) : (
                                <>
                                    <Plus className="size-3.5 mr-1.5" />
                                    Cadastrar NCM
                                </>
                            )}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal: Exclusão de NCM */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent className="w-full max-w-[400px] overflow-hidden gap-0 rounded-xl border-border bg-card p-0 shadow-xl">
                    <DialogTitle className="sr-only">Confirmar Exclusão</DialogTitle>
                    <DialogDescription className="sr-only">Confirmar exclusão do NCM {ncmToDelete}</DialogDescription>
                    
                    <div className="px-6 pt-6 pb-4">
                        <h2 className="text-sm font-semibold tracking-tight text-foreground">
                            Excluir NCM
                        </h2>
                        <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                            Tem certeza que deseja excluir o NCM <span className="font-mono font-semibold text-foreground">{ncmToDelete}</span>? 
                            Essa ação removerá os parâmetros fiscais padrão deste código.
                        </p>
                    </div>

                    <div className="border-t border-border px-6 py-4 flex items-center justify-end gap-2 bg-muted/10">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsDeleteDialogOpen(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={handleConfirmDelete}
                        >
                            <Trash2 className="size-3.5 mr-1.5" />
                            Excluir Registro
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
