'use client';

import React, { useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { StateSalesMetric, RegionSalesMetric, SalesMetricType } from '../types';
import { BrazilResponsiveCanvasMap } from './BrazilResponsiveCanvasMap';
import { formatCurrency, cn } from '@/lib/utils';

interface RegionalSalesCardProps {
  stateMap: Record<string, StateSalesMetric>;
  regionsList: RegionSalesMetric[];
  selectedMetric: SalesMetricType;
  onChangeMetric: (m: SalesMetricType) => void;
  selectedUF: string | null;
  onSelectUF: (uf: string | null) => void;
  isUpdating?: boolean;
}

export function RegionalSalesCard({
  stateMap,
  regionsList,
  selectedMetric,
  onChangeMetric,
  selectedUF,
  onSelectUF,
  isUpdating = false,
}: RegionalSalesCardProps) {
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);

  return (
    <div className="flex flex-col border border-border rounded-lg bg-card overflow-hidden shadow-2xs relative">
      {/* Updating indicator */}
      {isUpdating && (
        <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/20 overflow-hidden pointer-events-none z-10">
          <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
        </div>
      )}

      {/* Header Bar */}
      <div className="px-4 py-3 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-muted/20">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-primary" />
            <h3 className="text-sm sm:text-base font-semibold text-foreground tracking-tight font-display">
              Vendas por Região & Estados
            </h3>
            {isUpdating && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary opacity-80" />
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono">
            Malha territorial oficial do IBGE com projeção proporcional e densidade de vendas
          </p>
        </div>

        {/* Metric Selector Pills (Pareto segmented buttons style) */}
        <div className="inline-flex items-center p-0.5 bg-muted/60 border border-border rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onChangeMetric('revenue')}
            className={cn(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
              selectedMetric === 'revenue'
                ? 'bg-background text-foreground shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Faturamento
          </button>
          <button
            type="button"
            onClick={() => onChangeMetric('orders')}
            className={cn(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
              selectedMetric === 'orders'
                ? 'bg-background text-foreground shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Pedidos
          </button>
          <button
            type="button"
            onClick={() => onChangeMetric('ticket')}
            className={cn(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
              selectedMetric === 'ticket'
                ? 'bg-background text-foreground shadow-2xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Ticket Médio
          </button>
        </div>
      </div>

      {/* Content: Map & Regional Breakdown */}
      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Interactive Canvas 2D Map */}
        <div className="lg:col-span-7 flex flex-col justify-center min-w-0">
          <BrazilResponsiveCanvasMap
            stateMap={stateMap}
            selectedMetric={selectedMetric}
            selectedUF={selectedUF}
            onSelectUF={onSelectUF}
            activeRegionFilter={hoveredRegion}
          />
        </div>

        {/* Right: Regional Summary List */}
        <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Participação Regional
            </span>
            <span className="text-[11px] text-muted-foreground font-mono">
              Share / Volume
            </span>
          </div>

          <div className="space-y-3">
            {regionsList.map((region) => {
              const isHovered = hoveredRegion === region.regionName;
              return (
                <div
                  key={region.regionName}
                  onMouseEnter={() => setHoveredRegion(region.regionName)}
                  onMouseLeave={() => setHoveredRegion(null)}
                  className={cn(
                    'p-2.5 rounded-lg border transition-all cursor-pointer',
                    isHovered
                      ? 'bg-muted/70 border-primary/40 shadow-xs'
                      : 'bg-muted/20 border-border/60 hover:bg-muted/40 hover:border-border'
                  )}
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: region.color }}
                      />
                      <span className="font-semibold text-foreground">
                        {region.regionName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-semibold text-foreground">
                        {selectedMetric === 'revenue'
                          ? formatCurrency(region.revenue)
                          : selectedMetric === 'orders'
                          ? `${region.orders.toLocaleString('pt-BR')} ped.`
                          : formatCurrency(region.avgTicket)}
                      </span>
                      <span className="text-muted-foreground text-[11px] font-medium w-9 text-right">
                        {region.sharePercent.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-muted rounded-full mt-2 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(region.sharePercent, 3)}%`,
                        backgroundColor: region.color,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1.5">
                    <span>{region.orders.toLocaleString('pt-BR')} pedidos</span>
                    <span>Ticket Médio: {formatCurrency(region.avgTicket)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
