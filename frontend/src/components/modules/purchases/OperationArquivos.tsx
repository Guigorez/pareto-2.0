'use client';

import { BareButton } from "@/components/ui/button"
import React, { useState } from 'react';
import { FileSpreadsheet, BarChart3, Loader2, Download, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import api from '@/services/api';
import { Badge } from '@/components/ui/badge';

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
        iconBg: 'bg-indigo-500/10',
        iconColor: 'text-indigo-600 dark:text-indigo-400',
        badge: 'Gerencial',
    },
    {
        key: 'unit-cost',
        label: 'Custo Unitário',
        description: 'Breakdown completo de impostos, despesas aduaneiras e margens por SKU.',
        icon: BarChart3,
        iconBg: 'bg-rose-500/10',
        iconColor: 'text-rose-600 dark:text-rose-400',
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
        <div className="space-y-6 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Header */}
            <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">Central de Relatórios</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Gere e exporte planilhas dinâmicas diretamente dos dados da operação.
                </p>
            </div>

            {/* Reports Grid */}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {REPORTS.map(({ key, label, description, icon: Icon, iconBg, iconColor, badge }) => {
                    const isLoading = downloading === key;
                    const isDisabled = !!downloading;

                    return (
                        <BareButton
                            key={key}
                            onClick={() => downloadReport(key, label)}
                            disabled={isDisabled}
                            className={`group relative flex flex-col items-start gap-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 text-left shadow-xs transition-all duration-150
                                ${!isDisabled ? 'hover:border-zinc-300 dark:hover:border-zinc-700 cursor-pointer' : 'opacity-60 cursor-not-allowed'}
                            `}
                        >
                            {/* Badge */}
                            <Badge variant="zinc" size="xs" className="absolute top-4 right-4">
                                {badge}
                            </Badge>

                            {/* Icon */}
                            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${iconBg}`}>
                                {isLoading ? (
                                    <Loader2 className={`h-4 w-4 animate-spin ${iconColor}`} />
                                ) : (
                                    <Icon className={`h-4 w-4 ${iconColor}`} />
                                )}
                            </div>

                            {/* Content */}
                            <div className="flex-1 space-y-1">
                                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">{label}</h3>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{description}</p>
                            </div>

                            {/* Footer */}
                            <div className={`flex items-center gap-1.5 text-xs font-medium ${iconColor} transition-all duration-150 group-hover:gap-2`}>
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
                        </BareButton>
                    );
                })}
            </div>

            {/* Tip */}
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 text-center pb-2">
                Os relatórios são gerados em tempo real a partir dos dados atuais da operação.
            </p>
        </div>
    );
}
