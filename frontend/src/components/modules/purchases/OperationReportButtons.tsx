'use client';

import React, { useState } from 'react';
import { FileSpreadsheet, Package, BarChart3, ClipboardList, Loader2, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
        description: 'Metas e custos gerais',
        icon: FileSpreadsheet,
        color: 'text-indigo-600',
    },
    {
        key: 'proforma',
        label: 'Proforma Invoice (PI)',
        description: 'FOB, itens e totais',
        icon: ClipboardList,
        color: 'text-emerald-600',
    },
    {
        key: 'packing-list',
        label: 'Packing List',
        description: 'Logística: Pesos e CBM',
        icon: Package,
        color: 'text-amber-600',
    },
    {
        key: 'unit-cost',
        label: 'Custo Unitário',
        description: 'Impostos e margens',
        icon: BarChart3,
        color: 'text-rose-600',
    },
] as const;

export function OperationReportButtons({ operationId, operationName }: Props) {
    const [downloading, setDownloading] = useState<string | null>(null);

    const downloadXlsx = async (reportKey: string, label: string) => {
        setDownloading(reportKey);
        try {
            const res = await api.get(`/reports/operations/${operationId}/${reportKey}`, {
                responseType: 'blob',
            });

            // Create a download link from the blob
            const blob = new Blob([res.data], { 
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
            });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute(
                'download',
                `${reportKey}_${operationName ?? operationId}.xlsx`
            );
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            toast.success(`${label} baixado com sucesso!`);
        } catch (err) {
            console.error(err);
            toast.error(`Erro ao gerar ${label}. Tente novamente.`);
        } finally {
            setDownloading(null);
        }
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    className="gap-2 text-slate-700 border-slate-200 hover:bg-slate-50 w-full md:w-auto justify-between"
                    disabled={!!downloading}
                >
                    <div className="flex items-center gap-2">
                        {downloading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                        )}
                        <span>Exportar Planilhas</span>
                    </div>
                    <ChevronDown className="w-4 h-4 opacity-60" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs text-slate-500 font-normal">
                    Selecione o formato para download
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {REPORTS.map(({ key, label, description, icon: Icon, color }) => (
                    <DropdownMenuItem
                        key={key}
                        onClick={() => downloadXlsx(key, label)}
                        disabled={downloading === key}
                        className="gap-3 cursor-pointer py-2.5"
                    >
                        {downloading === key ? (
                            <Loader2 className="w-5 h-5 animate-spin text-slate-400 flex-shrink-0" />
                        ) : (
                            <Icon className={`w-5 h-5 flex-shrink-0 ${color}`} />
                        )}
                        <div className="flex flex-col">
                            <span className="text-sm font-semibold">{label}</span>
                            <span className="text-[11px] text-slate-500 leading-tight">{description}</span>
                        </div>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
