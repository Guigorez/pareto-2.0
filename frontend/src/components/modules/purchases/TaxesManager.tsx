'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowRight,
    Calculator,
    ChevronRight,
    FileBadge,
    Info,
    Link2,
    Loader2,
    Pencil,
    Scale,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    createNcm,
    deleteNcm,
    fetchNcms,
    fetchProductCatalog,
    updateNcm,
    updateProductInCatalog,
    type NcmTax,
    type PurchaseItem,
} from '@/api/purchase';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { useUserContext } from '@/context/UserContext';
import { cn } from '@/lib/utils';
import styles from './TaxesManager.module.css';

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

type NcmRateKey = 'ii_rate' | 'ipi_rate' | 'pis_rate' | 'cofins_rate' | 'icms_rate';

interface NcmFormState {
    ncm_code: string;
    description: string;
    ii_rate: string;
    ipi_rate: string;
    pis_rate: string;
    cofins_rate: string;
    icms_rate: string;
}

const EMPTY_NCM_FORM: NcmFormState = {
    ncm_code: '',
    description: '',
    ii_rate: '',
    ipi_rate: '',
    pis_rate: '',
    cofins_rate: '',
    icms_rate: '',
};

const TAX_RATE_ROWS: Array<{ key: NcmRateKey; label: string; color: string }> = [
    { key: 'ii_rate', label: 'II', color: '#7753d9' },
    { key: 'ipi_rate', label: 'IPI', color: '#eb9553' },
    { key: 'pis_rate', label: 'PIS', color: '#28a79c' },
    { key: 'cofins_rate', label: 'COFINS', color: '#4d8ee3' },
    { key: 'icms_rate', label: 'ICMS', color: '#a08ac9' },
];

const MODAL_OVERLAY_CLASS =
    'bg-[#160f2b]/[0.34] backdrop-blur-[4px] dark:bg-[#0b0814]/60';

const MODAL_CONTENT_CLASS =
    'max-h-[85dvh] gap-0 overflow-y-auto overscroll-contain rounded-[18px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#fff)] p-0 text-[var(--aurora-ink,#24212e)] shadow-[0_22px_70px_#1d103536] sm:max-h-[85vh] sm:p-0 dark:shadow-[0_22px_70px_rgba(0,0,0,0.45)]';

const percentFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function normalizeNcmCode(code?: string | null): string {
    return (code ?? '').replace(/\D/g, '');
}

function formatNcmCode(code?: string | null): string {
    const raw = (code ?? '').trim();
    if (!raw) return '—';
    const digits = normalizeNcmCode(raw);
    if (digits.length === 8) {
        return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
    }
    return raw;
}

function formatPercent(rate: number | null | undefined): string {
    if (rate == null || !Number.isFinite(rate)) return '—';
    return `${percentFormatter.format(rate * 100)}%`;
}

function formatRateInput(rate: number | null | undefined): string {
    if (rate == null || !Number.isFinite(rate)) return '';
    return percentFormatter.format(rate * 100);
}

function parseRateInput(value: string): number | null {
    const trimmed = value.trim().replace(',', '.');
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return null;
    return parsed / 100;
}

function foldText(text: string): string {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function formatBrl(value: number): string {
    return brlFormatter.format(value);
}

function StampArt() {
    return (
        <svg aria-hidden="true" viewBox="0 0 140 128" className={styles.customsStamp}>
            <g transform="rotate(-17 73 64)" fill="none" stroke="currentColor">
                <circle cx="75" cy="64" r="50" strokeWidth="3" />
                <circle cx="75" cy="64" r="44" strokeWidth="1.5" strokeDasharray="2 3" />
                <circle cx="75" cy="64" r="31" strokeWidth="2" />
                <ellipse cx="75" cy="64" rx="14" ry="31" strokeWidth="1.6" />
                <path
                    d="M48 49Q76 64 102 49M48 79Q75 64 102 79M44 64H106M75 33V95"
                    strokeWidth="1.6"
                />
                {[0, 6, 12].map((offset) => (
                    <path
                        key={offset}
                        d={`M-15 ${76 + offset}q13 -10 26 0t26 0t26 0`}
                        strokeWidth="2"
                    />
                ))}
                <path
                    fill="currentColor"
                    stroke="none"
                    d="M31 48l4 3 5 -2 -2 5 3 4 -5 -1 -4 4 0 -6 -4 -3 5 -1ZM113 64l3 3 5 -1 -3 4 2 4 -5 -1 -4 3 1 -5 -4 -3 5 -1Z"
                />
            </g>
        </svg>
    );
}

/**
 * TaxesManager
 *
 * Tributos e NCMs — gestão de alíquotas por NCM (II, IPI, PIS, COFINS, ICMS),
 * vínculo de SKUs do catálogo e referência da Taxa SISCOMEX.
 */
export default function TaxesManager() {
    const router = useRouter();
    const uid = useId();
    const searchInputId = `${uid}-search`;
    const simInputId = `${uid}-sim`;
    const ncmCodeInputId = `${uid}-ncm-code`;
    const ncmDescInputId = `${uid}-ncm-description`;
    const ncmRateInputIds: Record<NcmRateKey, string> = {
        ii_rate: `${uid}-ncm-ii`,
        ipi_rate: `${uid}-ncm-ipi`,
        pis_rate: `${uid}-ncm-pis`,
        cofins_rate: `${uid}-ncm-cofins`,
        icms_rate: `${uid}-ncm-icms`,
    };

    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [catalog, setCatalog] = useState<PurchaseItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [assignedOnly, setAssignedOnly] = useState(false);
    const [selectedCode, setSelectedCode] = useState<string | null>(null);
    const listRef = useRef<HTMLElement | null>(null);
    const detailRef = useRef<HTMLElement | null>(null);

    // Siscomex Interactive Simulator State
    const [simulatedAdditions, setSimulatedAdditions] = useState<number>(3);
    const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);

    // NCM Form State
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingNcm, setEditingNcm] = useState<NcmTax | null>(null);
    const [formData, setFormData] = useState<NcmFormState>({ ...EMPTY_NCM_FORM });
    const [isSavingNcm, setIsSavingNcm] = useState(false);

    // Link Products Modal State
    const [isLinkDialogOpen, setIsLinkDialogOpen] = useState(false);
    const [linkingNcm, setLinkingNcm] = useState<NcmTax | null>(null);
    const [selectedProductIds, setSelectedProductIds] = useState<Set<number>>(() => new Set());
    const [isSavingLinks, setIsSavingLinks] = useState(false);

    // Delete Modal State
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [ncmToDelete, setNcmToDelete] = useState<string | null>(null);
    const [isDeletingNcm, setIsDeletingNcm] = useState(false);

    const { activeCompanySlug } = useUserContext();

    const linkedProductsByNcm = useMemo(() => {
        const map = new Map<string, PurchaseItem[]>();
        for (const product of catalog) {
            const code = normalizeNcmCode(product.ncm_code);
            if (!code) continue;
            const list = map.get(code);
            if (list) list.push(product);
            else map.set(code, [product]);
        }
        return map;
    }, [catalog]);

    const loadData = useCallback(async (preferredCode?: string) => {
        setLoading(true);
        try {
            const [ncmsData, catalogData] = await Promise.all([
                fetchNcms(),
                fetchProductCatalog().catch((err) => {
                    console.error('Erro ao carregar catálogo de produtos:', err);
                    return [] as PurchaseItem[];
                }),
            ]);
            setNcms(ncmsData || []);
            setCatalog(catalogData || []);
            if (preferredCode !== undefined) {
                setSearch('');
                setAssignedOnly(false);
                setSelectedCode(preferredCode);
            }
        } catch (err) {
            console.error('Erro ao carregar dados de NCM:', err);
            toast.error('Erro ao carregar dados de NCM.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadData();
    }, [activeCompanySlug, loadData]);

    const openAdd = useCallback(() => {
        setEditingNcm(null);
        setFormData({ ...EMPTY_NCM_FORM });
        setIsDialogOpen(true);
    }, []);

    // Banner "+ Novo NCM" (catálogo / impostos) dispara este evento global.
    useEffect(() => {
        const handleOpenNewNcm = () => {
            openAdd();
        };
        window.addEventListener('pareto:open-new-ncm', handleOpenNewNcm);
        return () => window.removeEventListener('pareto:open-new-ncm', handleOpenNewNcm);
    }, [openAdd]);

    const sortedNcms = useMemo(
        () =>
            [...ncms].sort((a, b) =>
                (a.description || '').localeCompare(b.description || '', 'pt-BR')
            ),
        [ncms]
    );

    const searchTerm = foldText(search.trim()).replace(/\./g, '');

    const searchHaystackByNcm = useMemo(() => {
        const map = new Map<string, string>();
        for (const ncm of sortedNcms) {
            const linked = linkedProductsByNcm.get(normalizeNcmCode(ncm.ncm_code)) ?? [];
            map.set(
                ncm.ncm_code,
                foldText(
                    [
                        ncm.ncm_code,
                        formatNcmCode(ncm.ncm_code),
                        ncm.description || '',
                        ...linked.map((product) =>
                            `${product.product_name || ''} ${product.product_sku || ''} ${product.product_code || ''}`
                        ),
                    ].join(' ')
                )
            );
        }
        return map;
    }, [linkedProductsByNcm, sortedNcms]);

    const filteredNcms = useMemo(() => {
        return sortedNcms.filter((ncm) => {
            const linked = linkedProductsByNcm.get(normalizeNcmCode(ncm.ncm_code)) ?? [];
            if (assignedOnly && linked.length === 0) return false;
            if (!searchTerm) return true;
            const haystack = searchHaystackByNcm.get(ncm.ncm_code) ?? '';
            return haystack.includes(searchTerm);
        });
    }, [assignedOnly, linkedProductsByNcm, searchHaystackByNcm, searchTerm, sortedNcms]);

    useEffect(() => {
        if (filteredNcms.length === 0) {
            if (selectedCode !== null) setSelectedCode(null);
            return;
        }
        if (!selectedCode || !filteredNcms.some((ncm) => ncm.ncm_code === selectedCode)) {
            setSelectedCode(filteredNcms[0].ncm_code);
        }
    }, [filteredNcms, selectedCode]);

    const scrollToPanel = useCallback((target: HTMLElement | null) => {
        if (!target || typeof window === 'undefined') return;
        if (
            typeof window.matchMedia !== 'function' ||
            !window.matchMedia('(max-width: 767px)').matches
        ) {
            return;
        }
        window.requestAnimationFrame(() => {
            target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        });
    }, []);

    const handleSelectNcm = useCallback(
        (code: string) => {
            setSelectedCode(code);
            scrollToPanel(detailRef.current);
        },
        [scrollToPanel],
    );

    const selectedNcm =
        filteredNcms.find((ncm) => ncm.ncm_code === selectedCode) ?? filteredNcms[0] ?? null;
    const selectedProducts = selectedNcm
        ? linkedProductsByNcm.get(normalizeNcmCode(selectedNcm.ncm_code)) ?? []
        : [];

    const openEdit = (ncm: NcmTax) => {
        setEditingNcm(ncm);
        setFormData({
            ncm_code: formatNcmCode(ncm.ncm_code),
            description: ncm.description || '',
            ii_rate: formatRateInput(ncm.ii_rate),
            ipi_rate: formatRateInput(ncm.ipi_rate),
            pis_rate: formatRateInput(ncm.pis_rate),
            cofins_rate: formatRateInput(ncm.cofins_rate),
            icms_rate: formatRateInput(ncm.icms_rate),
        });
        setIsDialogOpen(true);
    };

    const handleSaveNcm = async () => {
        const cleanCode = editingNcm ? editingNcm.ncm_code : formData.ncm_code.trim();
        if (!editingNcm && !cleanCode) {
            toast.error('Informe o código NCM.');
            return;
        }

        const parsedRates = Object.fromEntries(
            TAX_RATE_ROWS.map(({ key }) => [key, parseRateInput(formData[key])])
        ) as Record<NcmRateKey, number | null>;

        const invalidRate = TAX_RATE_ROWS.find(({ key }) => parsedRates[key] === null);
        if (invalidRate) {
            toast.error('Informe alíquotas numéricas válidas.');
            return;
        }

        const rates = Object.fromEntries(
            TAX_RATE_ROWS.map(({ key }) => [key, parsedRates[key] ?? 0])
        ) as Record<NcmRateKey, number>;

        setIsSavingNcm(true);
        try {
            const dataToSave = {
                ncm_code: cleanCode,
                description: formData.description.trim(),
                ii_rate: rates.ii_rate,
                ipi_rate: rates.ipi_rate,
                pis_rate: rates.pis_rate,
                cofins_rate: rates.cofins_rate,
                icms_rate: rates.icms_rate,
            };

            if (editingNcm) {
                await updateNcm(editingNcm.ncm_code, dataToSave);
                toast.success(
                    editingNcm.ncm_code !== cleanCode
                        ? `NCM alterado de ${editingNcm.ncm_code} para ${cleanCode} com sucesso!`
                        : 'NCM atualizado com sucesso!'
                );
            } else {
                await createNcm(dataToSave);
                toast.success('NCM adicionado com sucesso!');
            }

            setIsDialogOpen(false);
            setEditingNcm(null);
            await loadData(cleanCode);
        } catch (err: unknown) {
            console.error('Erro ao salvar NCM:', err);
            const detailMsg = (err as { response?: { data?: { detail?: unknown } } })?.response?.data
                ?.detail;
            toast.error(typeof detailMsg === 'string' ? detailMsg : 'Erro ao salvar NCM.');
        } finally {
            setIsSavingNcm(false);
        }
    };

    const openLinkDialog = (ncm: NcmTax) => {
        const targetNorm = normalizeNcmCode(ncm.ncm_code);
        setLinkingNcm(ncm);
        setSelectedProductIds(
            new Set(
                catalog
                    .filter((product) => normalizeNcmCode(product.ncm_code) === targetNorm)
                    .map((product) => product.id)
            )
        );
        setIsLinkDialogOpen(true);
    };

    const toggleProductSelection = (productId: number) => {
        setSelectedProductIds((prev) => {
            const next = new Set(prev);
            if (next.has(productId)) next.delete(productId);
            else next.add(productId);
            return next;
        });
    };

    const handleSaveLinks = async () => {
        if (!linkingNcm) return;
        const targetCode = linkingNcm.ncm_code;
        const targetNorm = normalizeNcmCode(targetCode);

        const changes: Array<{ id: number; ncm_code: string }> = [];
        for (const product of catalog) {
            const isSelected = selectedProductIds.has(product.id);
            const currentNorm = normalizeNcmCode(product.ncm_code);
            const isLinkedToTarget = currentNorm === targetNorm;
            if (isSelected && product.ncm_code !== targetCode) {
                changes.push({ id: product.id, ncm_code: targetCode });
            } else if (!isSelected && isLinkedToTarget) {
                changes.push({ id: product.id, ncm_code: '' });
            }
        }

        setIsSavingLinks(true);
        try {
            await Promise.all(
                changes.map((change) =>
                    updateProductInCatalog(change.id, { ncm_code: change.ncm_code })
                )
            );
            toast.success('Vínculos atualizados com sucesso!');
            setIsLinkDialogOpen(false);
            setLinkingNcm(null);
            await loadData();
        } catch (err: unknown) {
            console.error('Erro ao salvar vínculos de produtos:', err);
            const detailMsg = (err as { response?: { data?: { detail?: unknown } } })?.response?.data
                ?.detail;
            toast.error(
                typeof detailMsg === 'string' ? detailMsg : 'Erro ao salvar vínculos.'
            );
        } finally {
            setIsSavingLinks(false);
        }
    };

    const openDeleteNcm = (code: string) => {
        setNcmToDelete(code);
        setIsDeleteDialogOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!ncmToDelete) return;
        setIsDeletingNcm(true);
        try {
            await deleteNcm(ncmToDelete);
            toast.success('NCM excluído com sucesso.');
            setIsDeleteDialogOpen(false);
            setNcmToDelete(null);
            if (selectedCode === ncmToDelete) setSelectedCode(null);
            await loadData();
        } catch (err) {
            console.error('Erro ao excluir NCM:', err);
            toast.error('Erro ao excluir NCM.');
        } finally {
            setIsDeletingNcm(false);
        }
    };

    const calculatedSiscomex = calculateSiscomexFee(Math.max(1, simulatedAdditions || 1));
    const isInitialLoading = loading && ncms.length === 0;

    return (
        <div className={styles.root}>
            <div className={styles.taxLayout}>
                <section ref={listRef} aria-label="NCMs cadastrados" className={styles.listPane}>
                    <div className={styles.taxTools}>
                        <div className={styles.choice} role="group" aria-label="Filtrar NCMs">
                            <button
                                type="button"
                                className={cn(
                                    styles.choiceButton,
                                    !assignedOnly && styles.choiceButtonActive
                                )}
                                aria-pressed={!assignedOnly}
                                onClick={() => setAssignedOnly(false)}
                            >
                                Todos
                            </button>
                            <button
                                type="button"
                                className={cn(
                                    styles.choiceButton,
                                    assignedOnly && styles.choiceButtonActive
                                )}
                                aria-pressed={assignedOnly}
                                onClick={() => setAssignedOnly(true)}
                            >
                                Com SKU
                            </button>
                        </div>
                        <span className={styles.push} aria-hidden="true" />
                        <label className={styles.searchQuery} htmlFor={searchInputId}>
                            <Search size={15} aria-hidden="true" />
                            <input
                                id={searchInputId}
                                type="search"
                                autoComplete="off"
                                className={styles.searchInput}
                                aria-label="Buscar NCM ou descrição"
                                placeholder="Código ou descrição"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                            />
                        </label>
                    </div>

                    <div className={cn(styles.tariffGrid, styles.tariffHead)} aria-hidden="true">
                        <span>NCM</span>
                        <span>Descrição comercial</span>
                        <span>SKUs</span>
                        <span />
                    </div>

                    <div className={styles.taxList}>
                        {isInitialLoading ? (
                            <div className={styles.workFree} role="status">
                                <Loader2 className={styles.spinner} size={26} aria-hidden="true" />
                                <b>Carregando NCMs...</b>
                            </div>
                        ) : filteredNcms.length === 0 ? (
                            <div className={styles.workFree}>
                                <Search size={26} aria-hidden="true" />
                                <b>
                                    {assignedOnly && !searchTerm
                                        ? 'Nenhum vínculo'
                                        : 'Nenhum NCM encontrado'}
                                </b>
                                <button
                                    type="button"
                                    className={styles.plainButton}
                                    onClick={() => {
                                        setAssignedOnly(false);
                                        setSearch('');
                                    }}
                                >
                                    Mostrar todos
                                </button>
                            </div>
                        ) : (
                            filteredNcms.map((ncm) => {
                                const active = ncm.ncm_code === selectedNcm?.ncm_code;
                                const linkedCount =
                                    linkedProductsByNcm.get(normalizeNcmCode(ncm.ncm_code))?.length ??
                                    0;
                                return (
                                    <button
                                        key={ncm.id ?? ncm.ncm_code}
                                        type="button"
                                        className={cn(
                                            styles.tariffGrid,
                                            styles.tariffRow,
                                            active && styles.tariffRowActive
                                        )}
                                        aria-pressed={active}
                                        onClick={() => handleSelectNcm(ncm.ncm_code)}
                                    >
                                        <b>{formatNcmCode(ncm.ncm_code)}</b>
                                        <span>{ncm.description || '—'}</span>
                                        <span>{linkedCount > 0 ? linkedCount : '—'}</span>
                                        <ChevronRight size={15} aria-hidden="true" />
                                    </button>
                                );
                            })
                        )}
                    </div>
                </section>

                <section
                    ref={detailRef}
                    className={styles.taxPanel}
                    aria-label={
                        selectedNcm
                            ? `Detalhes do NCM ${formatNcmCode(selectedNcm.ncm_code)}`
                            : 'Detalhes do NCM'
                    }
                >
                    {selectedNcm ? (
                        <>
                            <button
                                type="button"
                                className={styles.mobileBack}
                                onClick={() => scrollToPanel(listRef.current)}
                            >
                                ← Lista de NCMs
                            </button>
                            <div
                                key={selectedNcm.ncm_code}
                                className={styles.detailBody}
                            >
                            <div className={styles.customsPass}>
                                <StampArt />
                                <small>
                                    <FileBadge size={16} aria-hidden="true" />
                                    NCM
                                </small>
                                <strong>{formatNcmCode(selectedNcm.ncm_code)}</strong>
                                <b>{selectedNcm.description || '—'}</b>
                            </div>

                            <div className={styles.sectionHead}>
                                <h2 className={styles.sectionTitle}>Alíquotas</h2>
                                <span className={styles.push} aria-hidden="true" />
                                <button
                                    type="button"
                                    className={styles.addTask}
                                    onClick={() => openEdit(selectedNcm)}
                                >
                                    <Pencil size={14} aria-hidden="true" />
                                    Editar
                                </button>
                            </div>

                            <div className={styles.dutyList}>
                                {TAX_RATE_ROWS.map(({ key, label, color }) => {
                                    const rate = selectedNcm[key];
                                    const percentValue =
                                        typeof rate === 'number' && Number.isFinite(rate)
                                            ? rate * 100
                                            : null;
                                    const barWidth =
                                        percentValue == null
                                            ? 0
                                            : Math.max(0, Math.min(100, percentValue));
                                    return (
                                        <div key={key} className={styles.dutyRate}>
                                            <span>{label}</span>
                                            <span className={styles.dutyBar} aria-hidden="true">
                                                <i
                                                    style={{
                                                        width: `${barWidth}%`,
                                                        background: color,
                                                    }}
                                                />
                                            </span>
                                            <b>{formatPercent(rate)}</b>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className={styles.skuTies}>
                                <div className={styles.sectionHead}>
                                    <h2 className={styles.sectionTitle}>
                                        Produtos
                                        <span className={styles.count}>
                                            {selectedProducts.length}
                                        </span>
                                    </h2>
                                    <span className={styles.push} aria-hidden="true" />
                                    <button
                                        type="button"
                                        className={styles.addTask}
                                        onClick={() => openLinkDialog(selectedNcm)}
                                    >
                                        <Link2 size={15} aria-hidden="true" />
                                        Vincular SKU
                                    </button>
                                </div>

                                {selectedProducts.map((product) => (
                                    <button
                                        key={product.id}
                                        type="button"
                                        className={styles.detailOption}
                                        onClick={() => router.push('/compras/catalogo')}
                                        title="Abrir produto no catálogo"
                                    >
                                        <span className={styles.productLabel}>
                                            <ProductThumbnail
                                                src={product.photo_url}
                                                alt={product.product_name || 'Produto'}
                                                size="xs"
                                            />
                                            <span className={styles.productText}>
                                                <b title={product.product_name}>
                                                    {product.product_name || 'Produto sem nome'}
                                                </b>
                                                <small>
                                                    {product.product_sku ||
                                                        product.product_code ||
                                                        '—'}
                                                </small>
                                            </span>
                                        </span>
                                        <span className={styles.push} aria-hidden="true" />
                                        <ChevronRight size={15} aria-hidden="true" />
                                    </button>
                                ))}
                            </div>

                            <div className={styles.hubNote}>
                                <Info size={15} aria-hidden="true" />
                                <span>
                                    Alíquotas cadastradas manualmente, sem validação fiscal. O
                                    traço indica uma alíquota não informada.
                                </span>
                            </div>

                            <div className={styles.panelActions}>
                                <button
                                    type="button"
                                    className={styles.ghostAction}
                                    onClick={() => setIsSimulatorOpen(true)}
                                >
                                    <Calculator size={14} aria-hidden="true" />
                                    Taxa SISCOMEX
                                </button>
                                <button
                                    type="button"
                                    className={cn(styles.ghostAction, styles.ghostDanger)}
                                    onClick={() => openDeleteNcm(selectedNcm.ncm_code)}
                                >
                                    <Trash2 size={14} aria-hidden="true" />
                                    Excluir NCM
                                </button>
                            </div>
                            </div>
                        </>
                    ) : (
                        <div className={styles.workFree}>
                            {isInitialLoading ? (
                                <Loader2
                                    className={styles.spinner}
                                    size={26}
                                    aria-hidden="true"
                                />
                            ) : (
                                <Scale size={26} aria-hidden="true" />
                            )}
                            {!isInitialLoading && (
                                <button
                                    type="button"
                                    className={styles.plainButton}
                                    onClick={openAdd}
                                >
                                    Novo NCM
                                </button>
                            )}
                        </div>
                    )}
                </section>
            </div>

            {/* Modal: Cadastro / Edição de NCM */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent
                    showCloseButton={false}
                    overlayClassName={MODAL_OVERLAY_CLASS}
                    className={cn(MODAL_CONTENT_CLASS, 'sm:max-w-[500px]')}
                >
                    <div className={styles.modalPanel}>
                        <div className={styles.modalHeader}>
                            <DialogTitle className={styles.modalTitle}>
                                {editingNcm ? 'Editar NCM' : 'Novo NCM'}
                            </DialogTitle>
                            <DialogDescription className="sr-only">
                                {editingNcm
                                    ? `Edite a descrição e as alíquotas do NCM ${formatNcmCode(editingNcm.ncm_code)}.`
                                    : 'Informe o código NCM, a descrição comercial e as alíquotas.'}
                            </DialogDescription>
                            <button
                                type="button"
                                className={styles.modalClose}
                                onClick={() => setIsDialogOpen(false)}
                                aria-label="Fechar"
                                title="Fechar"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <form
                            className={styles.form}
                            onSubmit={(event) => {
                                event.preventDefault();
                                void handleSaveNcm();
                            }}
                        >
                            <label className={styles.fieldGroup} htmlFor={ncmCodeInputId}>
                                <span>Código NCM</span>
                                <input
                                    id={ncmCodeInputId}
                                    name="ncm_code"
                                    className={styles.field}
                                    inputMode="numeric"
                                    autoComplete="off"
                                    placeholder="0000.00.00"
                                    maxLength={10}
                                    required
                                    readOnly={Boolean(editingNcm)}
                                    value={formData.ncm_code}
                                    onChange={(event) =>
                                        setFormData((prev) => ({
                                            ...prev,
                                            ncm_code: event.target.value,
                                        }))
                                    }
                                />
                            </label>

                            <label className={styles.fieldGroup} htmlFor={ncmDescInputId}>
                                <span>Descrição comercial</span>
                                <input
                                    id={ncmDescInputId}
                                    name="description"
                                    className={styles.field}
                                    autoComplete="off"
                                    maxLength={120}
                                    placeholder="Ex.: Air Fryer"
                                    value={formData.description}
                                    onChange={(event) =>
                                        setFormData((prev) => ({
                                            ...prev,
                                            description: event.target.value,
                                        }))
                                    }
                                />
                            </label>

                            <div className={styles.taxForm}>
                                {TAX_RATE_ROWS.map(({ key, label }) => (
                                    <label
                                        key={key}
                                        className={styles.fieldGroup}
                                        htmlFor={ncmRateInputIds[key]}
                                    >
                                        <span>{label} (%)</span>
                                        <input
                                            id={ncmRateInputIds[key]}
                                            name={key}
                                            className={styles.field}
                                            type="text"
                                            inputMode="decimal"
                                            autoComplete="off"
                                            maxLength={9}
                                            placeholder="—"
                                            value={formData[key]}
                                            onChange={(event) =>
                                                setFormData((prev) => ({
                                                    ...prev,
                                                    [key]: event.target.value,
                                                }))
                                            }
                                        />
                                    </label>
                                ))}
                            </div>

                            <div className={styles.hubNote}>
                                <Info size={15} aria-hidden="true" />
                                <span>Deixe em branco as alíquotas desconhecidas.</span>
                            </div>

                            <div className={styles.dialogActions}>
                                <button
                                    type="button"
                                    className={styles.plainButton}
                                    onClick={() => setIsDialogOpen(false)}
                                    disabled={isSavingNcm}
                                >
                                    Cancelar
                                </button>
                                <span className={styles.push} aria-hidden="true" />
                                <button
                                    type="submit"
                                    className={styles.primaryButton}
                                    disabled={isSavingNcm}
                                >
                                    {isSavingNcm && (
                                        <Loader2
                                            className={styles.spinner}
                                            size={15}
                                            aria-hidden="true"
                                        />
                                    )}
                                    Salvar NCM
                                    <ArrowRight size={15} aria-hidden="true" />
                                </button>
                            </div>
                        </form>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal: Vincular produtos ao NCM */}
            <Dialog open={isLinkDialogOpen} onOpenChange={setIsLinkDialogOpen}>
                <DialogContent
                    showCloseButton={false}
                    overlayClassName={MODAL_OVERLAY_CLASS}
                    className={cn(MODAL_CONTENT_CLASS, 'sm:max-w-[520px]')}
                >
                    <div className={styles.modalPanel}>
                        <div className={styles.modalHeader}>
                            <DialogTitle className={styles.modalTitle}>
                                Vincular produtos
                            </DialogTitle>
                            <DialogDescription className="sr-only">
                                Selecione os produtos do catálogo vinculados ao NCM{' '}
                                {linkingNcm ? formatNcmCode(linkingNcm.ncm_code) : ''}.
                            </DialogDescription>
                            <button
                                type="button"
                                className={styles.modalClose}
                                onClick={() => setIsLinkDialogOpen(false)}
                                aria-label="Fechar"
                                title="Fechar"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        {linkingNcm && (
                            <div className={styles.taxId}>
                                {formatNcmCode(linkingNcm.ncm_code)} ·{' '}
                                {linkingNcm.description || '—'}
                            </div>
                        )}

                        <div className={styles.hubNote}>
                            <Info size={15} aria-hidden="true" />
                            <span>
                                Selecionar um SKU que já tem outro código substitui o vínculo no
                                catálogo.
                            </span>
                        </div>

                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                void handleSaveLinks();
                            }}
                        >
                            <div className={styles.taxPicks}>
                                {catalog.length === 0 ? (
                                    <p className={styles.picksEmpty}>
                                        Nenhum produto cadastrado no catálogo.
                                    </p>
                                ) : (
                                    catalog.map((product) => {
                                        const currentNorm = normalizeNcmCode(product.ncm_code);
                                        const targetNorm = linkingNcm
                                            ? normalizeNcmCode(linkingNcm.ncm_code)
                                            : '';
                                        const hasOtherCode =
                                            Boolean(currentNorm) && currentNorm !== targetNorm;
                                        return (
                                            <label key={product.id} className={styles.pickLabel}>
                                                <input
                                                    type="checkbox"
                                                    className={styles.pickCheckbox}
                                                    checked={selectedProductIds.has(product.id)}
                                                    onChange={() =>
                                                        toggleProductSelection(product.id)
                                                    }
                                                />
                                                <span className={styles.productLabel}>
                                                    <ProductThumbnail
                                                        src={product.photo_url}
                                                        alt={product.product_name || 'Produto'}
                                                        size="xs"
                                                    />
                                                    <span className={styles.productText}>
                                                        <b title={product.product_name}>
                                                            {product.product_name ||
                                                                'Produto sem nome'}
                                                        </b>
                                                        <small>
                                                            {product.product_sku ||
                                                                product.product_code ||
                                                                '—'}
                                                        </small>
                                                    </span>
                                                </span>
                                                {hasOtherCode && (
                                                    <span className={styles.pickCode}>
                                                        {formatNcmCode(product.ncm_code)}
                                                    </span>
                                                )}
                                            </label>
                                        );
                                    })
                                )}
                            </div>

                            <div className={styles.dialogActions}>
                                <button
                                    type="button"
                                    className={styles.plainButton}
                                    onClick={() => setIsLinkDialogOpen(false)}
                                    disabled={isSavingLinks}
                                >
                                    Cancelar
                                </button>
                                <span className={styles.push} aria-hidden="true" />
                                <button
                                    type="submit"
                                    className={styles.primaryButton}
                                    disabled={isSavingLinks}
                                >
                                    {isSavingLinks && (
                                        <Loader2
                                            className={styles.spinner}
                                            size={15}
                                            aria-hidden="true"
                                        />
                                    )}
                                    Salvar vínculos
                                    <ArrowRight size={15} aria-hidden="true" />
                                </button>
                            </div>
                        </form>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal: Exclusão de NCM */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent
                    showCloseButton={false}
                    overlayClassName={MODAL_OVERLAY_CLASS}
                    className={cn(MODAL_CONTENT_CLASS, 'sm:max-w-[380px]')}
                >
                    <div className={styles.modalPanel}>
                        <div className={styles.modalHeader}>
                            <DialogTitle className={styles.modalTitle}>Excluir NCM</DialogTitle>
                            <DialogDescription className="sr-only">
                                Confirmar exclusão do NCM{' '}
                                {ncmToDelete ? formatNcmCode(ncmToDelete) : ''}.
                            </DialogDescription>
                            <button
                                type="button"
                                className={styles.modalClose}
                                onClick={() => setIsDeleteDialogOpen(false)}
                                aria-label="Fechar"
                                title="Fechar"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <p className={styles.confirmText}>
                            Tem certeza que deseja excluir o NCM{' '}
                            <span className={styles.confirmCode}>
                                {ncmToDelete ? formatNcmCode(ncmToDelete) : ''}
                            </span>
                            ? Essa ação removerá os parâmetros fiscais padrão deste código.
                        </p>

                        <div className={styles.dialogActions}>
                            <button
                                type="button"
                                className={styles.plainButton}
                                onClick={() => setIsDeleteDialogOpen(false)}
                                disabled={isDeletingNcm}
                            >
                                Cancelar
                            </button>
                            <span className={styles.push} aria-hidden="true" />
                            <button
                                type="button"
                                className={styles.dangerButton}
                                onClick={() => void handleConfirmDelete()}
                                disabled={isDeletingNcm}
                            >
                                {isDeletingNcm ? (
                                    <Loader2
                                        className={styles.spinner}
                                        size={15}
                                        aria-hidden="true"
                                    />
                                ) : (
                                    <Trash2 size={15} aria-hidden="true" />
                                )}
                                Excluir NCM
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal: Taxa SISCOMEX (acesso discreto pelo rodapé do NCM) */}
            <Dialog open={isSimulatorOpen} onOpenChange={setIsSimulatorOpen}>
                <DialogContent
                    showCloseButton={false}
                    overlayClassName={MODAL_OVERLAY_CLASS}
                    className={cn(MODAL_CONTENT_CLASS, 'sm:max-w-[560px]')}
                >
                    <div className={styles.modalPanel}>
                        <div className={styles.modalHeader}>
                            <DialogTitle className={styles.modalTitle}>
                                Taxa de Utilização SISCOMEX
                            </DialogTitle>
                            <DialogDescription className="sr-only">
                                Simulador e faixas oficiais da Taxa SISCOMEX conforme a Portaria ME
                                nº 4.131/2021.
                            </DialogDescription>
                            <button
                                type="button"
                                className={styles.modalClose}
                                onClick={() => setIsSimulatorOpen(false)}
                                aria-label="Fechar"
                                title="Fechar"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <p className={styles.simIntro}>
                            Cobrada pelo governo por Declaração de Importação (DI/Duimp) conforme a
                            Portaria ME nº 4.131/2021. O Pareto rateia essa despesa no custo landed
                            de cada item da operação.
                        </p>

                        <div className={styles.simCard}>
                            <div className={styles.simField}>
                                <label htmlFor={simInputId} className={styles.simLabel}>
                                    Adições na DI
                                </label>
                                <input
                                    id={simInputId}
                                    type="number"
                                    min={1}
                                    max={200}
                                    className={styles.simInput}
                                    value={simulatedAdditions}
                                    onChange={(event) =>
                                        setSimulatedAdditions(
                                            Math.max(1, parseInt(event.target.value, 10) || 1)
                                        )
                                    }
                                />
                            </div>
                            <div className={styles.simResult}>
                                <span>Taxa estimada</span>
                                <strong>{formatBrl(calculatedSiscomex)}</strong>
                            </div>
                        </div>

                        <div className={styles.simTableWrap}>
                            <table className={styles.simTable}>
                                <thead>
                                    <tr>
                                        <th>Faixa de adições</th>
                                        <th>Valor / acréscimo</th>
                                        <th>Observação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {SISCOMEX_LEGAL_TIERS.map((tier) => (
                                        <tr key={tier.tier}>
                                            <td>{tier.tier}</td>
                                            <td>{tier.fee}</td>
                                            <td>{tier.rule}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className={styles.hubNote}>
                            <Info size={15} aria-hidden="true" />
                            <span>
                                No Pareto, o valor exato é recalculado dinamicamente para cada
                                operação com base na contagem de itens/adições ativas, garantindo
                                apuração precisa do custo unitário.
                            </span>
                        </div>

                        <div className={styles.dialogActions}>
                            <span className={styles.push} aria-hidden="true" />
                            <button
                                type="button"
                                className={styles.plainButton}
                                onClick={() => setIsSimulatorOpen(false)}
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
