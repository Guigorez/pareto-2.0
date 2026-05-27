'use client';

import React, { useState } from 'react';
import { FileSpreadsheet, Package, BarChart3, ClipboardList, Loader2, Download, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import api from '@/services/api';

interface Props {
    operationId: number;
    operationName?: string;
}

const REPORTS = [
    {
        key: 'summary',
        label: 'Resumo da Operação',
        description: 'Visão consolidada de metas, custos gerais e indicadores financeiros da operação.',
        icon: FileSpreadsheet,
        gradient: 'from-indigo-500 to-indigo-700',
        glow: 'hover:shadow-indigo-100',
        iconBg: 'bg-indigo-50',
        iconColor: 'text-indigo-600',
        badge: 'Gerencial',
    },
    {
        key: 'proforma',
        label: 'Proforma Invoice (PI)',
        description: 'Invoice proforma formal com preços FOB, totais e prazos de pagamento — 1 aba por contêiner.',
        icon: ClipboardList,
        gradient: 'from-sky-500 to-sky-700',
        glow: 'hover:shadow-sky-100',
        iconBg: 'bg-sky-50',
        iconColor: 'text-sky-600',
        badge: 'Fornecedor',
    },
    {
        key: 'commercial-invoice',
        label: 'Commercial Invoice (CI)',
        description: 'Invoice comercial formal com preços FOB, pesos, HS Code e totais — 1 aba por contêiner.',
        icon: FileSpreadsheet,
        gradient: 'from-emerald-500 to-emerald-700',
        glow: 'hover:shadow-emerald-100',
        iconBg: 'bg-emerald-50',
        iconColor: 'text-emerald-600',
        badge: 'Fornecedor',
    },
    {
        key: 'packing-list',
        label: 'Packing List',
        description: 'Detalhamento logístico completo: pesos brutos, líquidos, volumes CBM por caixa e SKU.',
        icon: Package,
        gradient: 'from-amber-500 to-amber-700',
        glow: 'hover:shadow-amber-100',
        iconBg: 'bg-amber-50',
        iconColor: 'text-amber-600',
        badge: 'Logística',
    },
    {
        key: 'unit-cost',
        label: 'Custo Unitário',
        description: 'Breakdown completo de impostos, despesas aduaneiras e margens por SKU.',
        icon: BarChart3,
        gradient: 'from-rose-500 to-rose-700',
        glow: 'hover:shadow-rose-100',
        iconBg: 'bg-rose-50',
        iconColor: 'text-rose-600',
        badge: 'Financeiro',
    },
] as const;

export function OperationArquivos({ operationId, operationName }: Props) {
    const [downloading, setDownloading] = useState<string | null>(null);

    const downloadReport = async (reportKey: string, label: string) => {
        setDownloading(reportKey);
        try {
            const res = await api.get(`/reports/operations/${operationId}/${reportKey}`, {
                responseType: 'blob',
            });
            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${reportKey}_${operationName ?? operationId}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success(`${label} exportado com sucesso!`);
        } catch {
            toast.error(`Erro ao gerar ${label}. Tente novamente.`);
        } finally {
            setDownloading(null);
        }
    };

    return (
        <div className="space-y-8 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Header */}
            <div>
                <h2 className="text-lg font-bold text-slate-800 tracking-tight">Central de Relatórios</h2>
                <p className="text-sm text-slate-500 mt-0.5">
                    Gere e exporte planilhas dinâmicas diretamente dos dados da operação.
                </p>
            </div>

            {/* Reports Grid */}
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
                {REPORTS.map(({ key, label, description, icon: Icon, glow, iconBg, iconColor, badge }) => {
                    const isLoading = downloading === key;
                    const isDisabled = !!downloading;

                    return (
                        <button
                            key={key}
                            onClick={() => downloadReport(key, label)}
                            disabled={isDisabled}
                            className={`group relative flex flex-col items-start gap-4 rounded-2xl border border-slate-100 bg-white p-5 text-left shadow-sm transition-all duration-200
                                ${!isDisabled ? `hover:shadow-lg ${glow} hover:-translate-y-0.5 hover:border-slate-200 cursor-pointer` : 'opacity-60 cursor-not-allowed'}
                            `}
                        >
                            {/* Badge */}
                            <span className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                                {badge}
                            </span>

                            {/* Icon */}
                            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconBg} transition-transform duration-200 group-hover:scale-105`}>
                                {isLoading ? (
                                    <Loader2 className={`h-5 w-5 animate-spin ${iconColor}`} />
                                ) : (
                                    <Icon className={`h-5 w-5 ${iconColor}`} />
                                )}
                            </div>

                            {/* Content */}
                            <div className="flex-1 space-y-1">
                                <h3 className="text-sm font-bold text-slate-800 leading-snug">{label}</h3>
                                <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
                            </div>

                            {/* Footer */}
                            <div className={`flex items-center gap-1.5 text-xs font-semibold ${iconColor} transition-all duration-150 group-hover:gap-2.5`}>
                                {isLoading ? (
                                    <span>Gerando...</span>
                                ) : (
                                    <>
                                        <Download className="h-3.5 w-3.5" />
                                        <span>Exportar .xlsx</span>
                                        <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0" />
                                    </>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Tip */}
            <p className="text-[11px] text-slate-400 text-center pb-2">
                Os relatórios são gerados em tempo real a partir dos dados atuais da operação.
            </p>
        </div>
    );
}
