'use client';

import React from 'react';
import { RepurchaseSuggestion } from '@/api/repurchase';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ShoppingCart } from 'lucide-react';

interface Props {
    data: RepurchaseSuggestion[];
}

export function RepurchaseTable({ data }: Props) {
    const formatBRL = (val: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

    const getUrgencyBadge = (urgency: string) => {
        switch (urgency) {
            case 'Crítico':
                return <Badge variant="destructive" className="bg-rose-500 hover:bg-rose-600">Crítico</Badge>;
            case 'Atenção':
                return <Badge className="bg-amber-500 hover:bg-amber-600 text-white border-none">Atenção</Badge>;
            case 'Planejável':
                return <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white border-none">Planejável</Badge>;
            default:
                return <Badge variant="secondary">{urgency}</Badge>;
        }
    };

    return (
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-slate-800">Sugestões de Recompra</h3>
                <div className="text-sm text-slate-400 font-medium">
                    {data.length} SKUs com necessidade identificada
                </div>
            </div>

            <div className="overflow-x-auto w-full pb-4 custom-scrollbar">
                <Table className="w-full border-collapse whitespace-nowrap">
                    <TableHeader className="bg-slate-50 border-b-2 border-slate-200">
                        <TableRow className="border-b-0 hover:bg-transparent uppercase text-[10px] font-bold tracking-wider text-slate-500">
                            <TableHead className="py-4">Produto / SKU</TableHead>
                            <TableHead className="text-center">Estoque Atual</TableHead>
                            <TableHead className="text-center">Previsão 30d</TableHead>
                            <TableHead className="text-center">Gap</TableHead>
                            <TableHead className="text-center">Qtd Sugerida</TableHead>
                            <TableHead className="text-right">CIF Médio</TableHead>
                            <TableHead className="text-right">Custo Est.</TableHead>
                            <TableHead className="text-center">Stockout</TableHead>
                            <TableHead className="text-center">Urgência</TableHead>
                            <TableHead className="text-center">Ação</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.map((item, idx) => (
                            <TableRow key={idx} className="hover:bg-slate-50 border-b border-slate-100 group">
                                <TableCell className="py-4">
                                    <div className="font-bold text-slate-800 text-sm">{item.product_name}</div>
                                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">{item.sku}</div>
                                </TableCell>
                                <TableCell className="text-center font-medium text-slate-600">
                                    {item.current_stock}
                                </TableCell>
                                <TableCell className="text-center font-bold text-blue-600">
                                    {item.forecast_30d}
                                </TableCell>
                                <TableCell className="text-center font-bold text-rose-500">
                                    {item.gap}
                                </TableCell>
                                <TableCell className="text-center">
                                    <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800">
                                        {item.suggested_quantity}
                                    </div>
                                </TableCell>
                                <TableCell className="text-right text-slate-500 font-medium">
                                    {formatBRL(item.avg_cif_cost)}
                                </TableCell>
                                <TableCell className="text-right font-bold text-slate-800">
                                    {formatBRL(item.estimated_cost)}
                                </TableCell>
                                <TableCell className="text-center">
                                    <div className={`text-xs font-bold ${item.days_until_stockout && item.days_until_stockout < 10 ? 'text-rose-600' : 'text-slate-500'}`}>
                                        {item.days_until_stockout === null ? '—' : `${item.days_until_stockout} dias`}
                                    </div>
                                </TableCell>
                                <TableCell className="text-center">
                                    {getUrgencyBadge(item.urgency)}
                                </TableCell>
                                <TableCell className="text-center">
                                    <button className="p-2.5 rounded-xl bg-slate-50 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 border border-slate-200 transition-all active:scale-95 group-hover:border-emerald-200 group-hover:shadow-sm">
                                        <ShoppingCart className="w-4 h-4" />
                                    </button>
                                </TableCell>
                            </TableRow>
                        ))}
                        {data.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={10} className="text-center py-20 text-slate-400 font-medium">
                                    Excelente! Nenhum SKU com necessidade imediata de recompra.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          height: 10px;
          width: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f8fafc;
          border-radius: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: #e2e8f0;
          border-radius: 8px;
          border: 2px solid #f8fafc;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #cbd5e1;
        }
      `}</style>
        </div>
    );
}
