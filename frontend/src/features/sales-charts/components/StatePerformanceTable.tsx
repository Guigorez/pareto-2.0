'use client';

import React, { useState } from 'react';
import { Search, Trophy } from 'lucide-react';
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
    <div className="flex flex-col border border-border rounded-lg bg-card overflow-hidden shadow-2xs">
      {/* Header with Search */}
      <div className="px-4 py-3 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-muted/20">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-primary" />
            <h3 className="text-sm sm:text-base font-semibold text-foreground tracking-tight font-display">
              Desempenho por Estado
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono">
            Ranking e detalhamento dos 27 estados e Distrito Federal
          </p>
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar estado ou região..."
            className="w-full h-8 pl-8 pr-3 text-xs bg-background text-foreground placeholder:text-muted-foreground border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
          />
        </div>
      </div>

      {/* Table */}
      <div className={cn("overflow-x-auto transition-opacity duration-200", isUpdating && "opacity-60")}>
        <table className="w-full text-xs text-left">
          <thead className="bg-muted/40 text-muted-foreground font-medium border-b border-border">
            <tr>
              <th className="py-2.5 px-4 w-12 text-center font-mono">#</th>
              <th className="py-2.5 px-4">Estado</th>
              <th className="py-2.5 px-4">Região</th>
              <th className="py-2.5 px-4 text-right">Faturamento</th>
              <th className="py-2.5 px-4 text-right">Pedidos</th>
              <th className="py-2.5 px-4 text-right">Ticket Médio</th>
              <th className="py-2.5 px-4 text-right min-w-[140px]">Participação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredStates.map((st) => {
              const isSelected = selectedUF === st.uf;
              return (
                <tr
                  key={st.uf}
                  onClick={() => onSelectUF(isSelected ? null : st.uf)}
                  className={cn(
                    'cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-primary/10 font-medium'
                      : 'hover:bg-muted/30'
                  )}
                >
                  <td className="py-2.5 px-4 text-center font-mono text-muted-foreground">
                    {st.rank}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold bg-muted px-1.5 py-0.5 rounded text-[11px] text-foreground">
                        {st.uf}
                      </span>
                      <span className="font-medium text-foreground">{st.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-muted-foreground">
                    {st.region}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-foreground">
                    {formatCurrency(st.revenue)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-muted-foreground">
                    {st.orders.toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-muted-foreground">
                    {formatCurrency(st.avgTicket)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${Math.max(st.sharePercent, 4)}%` }}
                        />
                      </div>
                      <span className="font-mono text-foreground tabular-nums w-10 text-right">
                        {st.sharePercent.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
