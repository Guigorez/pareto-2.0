'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from 'react';
import { Search, Trophy } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { StateSalesMetric } from '../types';
import { formatCurrency, cn } from '@/lib/utils';

interface StatePerformanceTableProps {
  statesList: StateSalesMetric[];
  selectedUF: string | null;
  onSelectUF: (uf: string | null) => void;
  isUpdating?: boolean;
}

export function StatePerformanceTable({
  statesList,
  selectedUF,
  onSelectUF,
  isUpdating = false,
}: StatePerformanceTableProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredStates = searchTerm.trim()
    ? statesList.filter(
        (st) =>
          st.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          st.uf.toLowerCase().includes(searchTerm.toLowerCase()) ||
          st.region.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : statesList;

  return (
    <div className="flex flex-col border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-white dark:bg-[#131316] overflow-hidden shadow-xs">
      {/* Header with Search */}
      <div className="px-4 py-3 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm sm:text-base font-semibold text-foreground tracking-tight">
              Desempenho por Estado
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ranking e detalhamento dos 27 estados e Distrito Federal
          </p>
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar estado ou região..."
            className="h-8 pl-8 pr-3 text-xs bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80"
          />
        </div>
      </div>

      {/* Table */}
      <div className={cn("overflow-x-auto transition-opacity duration-200", isUpdating && "opacity-60")}>
        {filteredStates.length === 0 ? (
          <EmptyState
            size="sm"
            icon={<Search />}
            title="Nenhum estado encontrado"
            description="Ajuste o termo de busca para visualizar outros estados."
          />
        ) : (
        <Table className="w-full text-xs text-left">
          <TableHeader className="bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/80 dark:border-zinc-800/80">
            <TableRow>
              <TableHead className="py-2.5 px-4 w-12 text-center font-mono">#</TableHead>
              <TableHead className="py-2.5 px-4">Estado</TableHead>
              <TableHead className="py-2.5 px-4">Região</TableHead>
              <TableHead className="py-2.5 px-4 text-right">Faturamento</TableHead>
              <TableHead className="py-2.5 px-4 text-right">Pedidos</TableHead>
              <TableHead className="py-2.5 px-4 text-right">Ticket Médio</TableHead>
              <TableHead className="py-2.5 px-4 text-right min-w-[140px]">Participação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filteredStates.map((st) => {
              const isSelected = selectedUF === st.uf;
              return (
                <TableRow
                  key={st.uf}
                  onClick={() => onSelectUF(isSelected ? null : st.uf)}
                  className={cn(
                    'cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-indigo-500/10 font-medium'
                      : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40'
                  )}
                >
                  <TableCell className="py-2.5 px-4 text-center font-mono tabular-nums text-muted-foreground">
                    {st.rank}
                  </TableCell>
                  <TableCell className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" size="xs" className="font-mono">
                        {st.uf}
                      </Badge>
                      <span className="font-medium text-foreground">{st.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-muted-foreground">
                    {st.region}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-foreground">
                    {formatCurrency(st.revenue)}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right font-mono tabular-nums text-muted-foreground">
                    {st.orders.toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right font-mono tabular-nums text-muted-foreground">
                    {formatCurrency(st.avgTicket)}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-full"
                          style={{ width: `${Math.max(st.sharePercent, 4)}%` }}
                        />
                      </div>
                      <span className="font-mono text-foreground tabular-nums w-10 text-right">
                        {st.sharePercent.toFixed(1)}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        )}
      </div>
    </div>
  );
}
