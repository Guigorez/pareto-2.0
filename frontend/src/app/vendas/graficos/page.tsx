'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { DateRange } from 'react-day-picker';
import { PageShell } from '@/components/layout/page/PageShell';
import { PageHeader } from '@/components/layout/page/PageHeader';
import { KpiGrid, KpiCard } from '@/components/layout/page/KpiCard';
import {
  DateFilterPopover,
  DateFilterApplyPayload,
  resolveActiveRange,
  formatDateRange,
  searchPresets,
  PeriodPresetKey,
  DatePresetItem,
  ComparisonType,
} from '@/features/sales-dashboard';
import {
  useRegionalSales,
  RegionalSalesCard,
  StatePerformanceTable,
  SalesMetricType,
} from '@/features/sales-charts';
import { formatCurrencyWithCents, formatNumber } from '@/lib/utils';
import { Globe2 } from 'lucide-react';

export default function SalesChartsPage() {
  // 1. Date & Filter State (Native to Pareto Sales System)
  const [dateFilter, setDateFilter] = useState<PeriodPresetKey>('mes');
  const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonType, setComparisonType] = useState<ComparisonType>('previous_period');
  const [customCompareRange, setCustomCompareRange] = useState<DateRange | undefined>(undefined);
  const [activeCalendarTab, setActiveCalendarTab] = useState<'primary' | 'compare'>('primary');
  const [presetSearchTerm, setPresetSearchTerm] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  // 2. Interactive Chart State
  const [selectedMetric, setSelectedMetric] = useState<SalesMetricType>('revenue');
  const [selectedUF, setSelectedUF] = useState<string | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const updateViewport = () => setIsMobileViewport(mediaQuery.matches);
    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  const { startDate, endDate } = useMemo(
    () => resolveActiveRange(dateFilter, customRange),
    [dateFilter, customRange]
  );

  const formattedDateRange = useMemo(
    () => formatDateRange(startDate, endDate),
    [startDate, endDate]
  );

  const filteredPresets = useMemo(
    () => searchPresets(presetSearchTerm),
    [presetSearchTerm]
  );

  const handleSelectPreset = (preset: DatePresetItem) => {
    setDateFilter(preset.key);
    if (preset.from && preset.to) {
      setCustomRange({ from: preset.from, to: preset.to });
    } else {
      setCustomRange(undefined);
    }
    setPresetSearchTerm('');
    setCalendarOpen(false);
  };

  const handleApplyFilter = (payload: DateFilterApplyPayload) => {
    setDateFilter(payload.dateFilter);
    setCustomRange(payload.customRange);
    setIsComparing(payload.isComparing);
    setComparisonType(payload.comparisonType);
    setCustomCompareRange(payload.customCompareRange);
    setCalendarOpen(false);
  };

  // 3. Load Regional Sales Data
  const salesState = useRegionalSales({
    startDate,
    endDate,
    selectedMetric,
  });

  const {
    metrics,
    stateMap,
    statesList,
    regionsList,
    isUpdating,
  } = salesState;

  return (
    <PageShell id="sales-charts-page">
      {/* Page Header with Native Pareto Controls */}
      <PageHeader
        title="Gráficos de Vendas"
        subtitle={`Desempenho geográfico por região e indicadores comerciais · ${formattedDateRange}`}
        actions={
          <DateFilterPopover
            open={calendarOpen}
            onOpenChange={setCalendarOpen}
            triggerDateDisplay={formattedDateRange}
            dateFilter={dateFilter}
            customRange={customRange}
            onSelectPreset={handleSelectPreset}
            onCustomRangeChange={setCustomRange}
            isComparing={isComparing}
            onComparingChange={setIsComparing}
            comparisonType={comparisonType}
            onComparisonTypeChange={setComparisonType}
            customCompareRange={customCompareRange}
            onCustomCompareRangeChange={setCustomCompareRange}
            presetSearchTerm={presetSearchTerm}
            onPresetSearchChange={setPresetSearchTerm}
            filteredPresets={filteredPresets}
            activeCalendarTab={activeCalendarTab}
            onActiveCalendarTabChange={setActiveCalendarTab}
            onApplyFilter={handleApplyFilter}
            isMobileViewport={isMobileViewport}
          />
        }
      />

      {/* Top KPI Cards (Native Pareto KpiGrid) */}
      <div className="mb-6">
        <KpiGrid>
          <KpiCard
            title="Faturamento Total"
            value={formatCurrencyWithCents(metrics.totalRevenue)}
            numericValue={metrics.totalRevenue}
            prefix="R$ "
            decimals={2}
            duration={600}
            subtitle={`Período: ${formattedDateRange}`}
            isUpdating={isUpdating}
          />
          <KpiCard
            title="Pedidos Consolidados"
            value={
              <>
                {formatNumber(metrics.totalOrders)}{' '}
                <span className="text-sm font-normal text-muted-foreground">ped.</span>
              </>
            }
            numericValue={metrics.totalOrders}
            suffix=" ped."
            duration={500}
            subtitle="Volume total no período"
            isUpdating={isUpdating}
          />
          <KpiCard
            title="Ticket Médio"
            value={formatCurrencyWithCents(metrics.avgTicket)}
            numericValue={metrics.avgTicket}
            prefix="R$ "
            decimals={2}
            duration={550}
            subtitle="Por pedido pago"
            isUpdating={isUpdating}
          />
          <KpiCard
            title="Cobertura Geográfica"
            value={
              <>
                {metrics.activeStatesCount}{' '}
                <span className="text-sm font-normal text-muted-foreground">/ 27 UFs</span>
              </>
            }
            icon={<Globe2 className="w-4 h-4 text-primary" />}
            subtitle="Presença territorial ativa"
            isUpdating={isUpdating}
          />
        </KpiGrid>
      </div>

      {/* Main Feature: O Primeiro Gráfico Solicitado - Vendas por Região com Mapa Canvas 2D Responsivo */}
      <div className="space-y-6">
        <RegionalSalesCard
          stateMap={stateMap}
          regionsList={regionsList}
          selectedMetric={selectedMetric}
          onChangeMetric={setSelectedMetric}
          selectedUF={selectedUF}
          onSelectUF={setSelectedUF}
          isUpdating={isUpdating}
        />

        {/* Tabela de Desempenho por Estado */}
        <StatePerformanceTable
          statesList={statesList}
          selectedUF={selectedUF}
          onSelectUF={setSelectedUF}
          isUpdating={isUpdating}
        />
      </div>
    </PageShell>
  );
}
