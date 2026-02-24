'use client';

import React, { useState } from 'react';
import { FileText, Package, BarChart3, ClipboardList, Loader2, ChevronDown } from 'lucide-react';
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
        description: 'Visão interna completa',
        icon: FileText,
        color: 'text-indigo-600',
    },
    {
        key: 'proforma',
        label: 'Proforma Invoice (PI)',
        description: 'Enviar ao fornecedor',
        icon: ClipboardList,
        color: 'text-emerald-600',
    },
    {
        key: 'packing-list',
        label: 'Packing List',
        description: 'Para a transportadora',
        icon: Package,
        color: 'text-amber-600',
    },
    {
        key: 'unit-cost',
        label: 'Custo Unitário',
        description: 'Breakdown por produto',
        icon: BarChart3,
        color: 'text-rose-600',
    },
] as const;

export function OperationPdfButtons({ operationId, operationName }: Props) {
    const [downloading, setDownloading] = useState<string | null>(null);

    const downloadPdf = async (reportKey: string, label: string) => {
        setDownloading(reportKey);
        try {
            const res = await api.get(`/reports/operations/${operationId}/${reportKey}`, {
                responseType: 'blob',
            });

            // Create a download link from the blob
            const blob = new Blob([res.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute(
                'download',
                `${reportKey}_${operationName ?? operationId}.pdf`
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
                    size="sm"
                    className="gap-2 text-slate-700 border-slate-200 hover:bg-slate-50"
                    disabled={!!downloading}
                >
                    {downloading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                        <FileText className="w-3.5 h-3.5" />
                    )}
                    Exportar PDF
                    <ChevronDown className="w-3 h-3 opacity-60" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs text-slate-500 font-normal">
                    Selecione o relatório
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {REPORTS.map(({ key, label, description, icon: Icon, color }) => (
                    <DropdownMenuItem
                        key={key}
                        onClick={() => downloadPdf(key, label)}
                        disabled={downloading === key}
                        className="gap-3 cursor-pointer py-2"
                    >
                        {downloading === key ? (
                            <Loader2 className="w-4 h-4 animate-spin text-slate-400 flex-shrink-0" />
                        ) : (
                            <Icon className={`w-4 h-4 flex-shrink-0 ${color}`} />
                        )}
                        <div className="flex flex-col">
                            <span className="text-sm font-medium">{label}</span>
                            <span className="text-xs text-slate-500">{description}</span>
                        </div>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
