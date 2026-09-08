'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  TrendingUp,
  Container,
  ShieldAlert,
  Tag,
  Activity,
} from 'lucide-react';
import { PageHeader, PageShell, KpiCard, KpiGrid } from '@/components/layout/page';
import { TagBadge } from '@/components/ui/tag-badge';
import { getForecastAlerts, ForecastAlert, scanInventoryHealth } from '@/api/forecasting';
import { InventoryAlertsTable } from './InventoryAlertsTable';
import { ContainerConsolidationSimulator } from './ContainerConsolidationSimulator';
import { SkuForecastViewer } from './SkuForecastViewer';
import { PromotionalScenarioSimulator } from './PromotionalScenarioSimulator';
import { ShadowAccuracyViewer } from './ShadowAccuracyViewer';
import { cn } from '@/lib/utils';

export function ForecastingExplorer() {
  const [activeTab, setActiveTab] = useState<'alerts' | 'consolidation' | 'sku' | 'promo' | 'shadow'>('alerts');

  const [alerts, setAlerts] = useState<ForecastAlert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [staleSkusCount, setStaleSkusCount] = useState(0);

  const fetchAlerts = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getForecastAlerts();
      setAlerts(data);

      // Count stale SKUs based on warning note
      const staleCount = data.filter((a) =>
        a.suggested_action.includes('AVISO: SNAPSHOT DEFASADO')
      ).length;
      setStaleSkusCount(staleCount);
    } catch (error) {
      console.error('Failed to load forecast alerts', error);
      // Fallback: If DB is empty, trigger a scan to populate
      try {
        const scanRes = await scanInventoryHealth();
        setStaleSkusCount(scanRes.stale_skus_count);
        const data = await getForecastAlerts();
        setAlerts(data);
      } catch (scanErr) {
        console.error('Scan also failed', scanErr);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  // Aggregate KPIs
  const kpis = useMemo(() => {
    let revenueAtRisk = 0;
    let idleCapitalAtRisk = 0;
    let criticalCount = 0;
    let warningCount = 0;

    alerts.forEach((alert) => {
      if (alert.severity === 'critical') {
        criticalCount++;
        revenueAtRisk += alert.revenue_at_risk || alert.financial_impact || 0;
      } else if (alert.severity === 'warning') {
        warningCount++;
      }

      if (alert.alert_type === 'overstock' || alert.alert_type === 'dead_stock') {
        idleCapitalAtRisk += alert.capital_at_risk || alert.financial_impact || 0;
      }
    });

    return {
      revenueAtRisk,
      idleCapitalAtRisk,
      criticalCount,
      warningCount,
      totalAlerts: alerts.length,
    };
  }, [alerts]);

  const fmtBrl = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val);

  return (
    <PageShell className="space-y-6">
      {/* ── Top Header ── */}
      <PageHeader
        title="Previsão & Reposição (Forecasting)"
        actions={
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              ENGINE CONSULTIVO
            </span>
          </div>
        }
      />

      {/* ── Top KPI Grid ── */}
      <KpiGrid cols={4}>
        <KpiCard
          title="Receita em Risco (Ruptura)"
          value={fmtBrl(kpis.revenueAtRisk)}
          subtitle={`${kpis.criticalCount} SKUs em ruptura iminente`}
          badge={<TagBadge color="#ef4444">Ruptura</TagBadge>}
        />
        <KpiCard
          title="Capital Ocioso (Excesso)"
          value={fmtBrl(kpis.idleCapitalAtRisk)}
          subtitle="Cobertura > 180 dias ou sem giro"
          badge={<TagBadge color="#a855f7">Excesso</TagBadge>}
        />
        <KpiCard
          title="Alertas de Inventário"
          value={`${kpis.totalAlerts} Ativos`}
          subtitle={`${kpis.criticalCount} Críticos · ${kpis.warningCount} Atenção`}
          badge={<TagBadge color="#f59e0b">Alertas</TagBadge>}
        />
        <KpiCard
          title="Telemetria de Snapshots"
          value={staleSkusCount === 0 ? '100% Atualizado' : `${staleSkusCount} Defasados`}
          subtitle={
            staleSkusCount === 0
              ? 'Sincronização ERP < 48h'
              : 'Verificar contagem física no ERP'
          }
          badge={
            <TagBadge color={staleSkusCount === 0 ? '#10b981' : '#f59e0b'}>
              {staleSkusCount === 0 ? 'Sync OK' : 'Gate 2'}
            </TagBadge>
          }
        />
      </KpiGrid>

      {/* ── Tabs Navigation Bar ── */}
      <div className="flex items-center justify-between border-b border-border">
        <div className="flex items-center gap-6 overflow-x-auto -mb-px">
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={cn(
              'flex items-center gap-2 py-3 text-xs font-medium transition-all cursor-pointer whitespace-nowrap border-b-2',
              activeTab === 'alerts'
                ? 'border-primary text-primary font-bold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Alertas de Estoque & Ruptura</span>
            {kpis.totalAlerts > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] font-mono font-bold rounded-full bg-primary/10 text-primary">
                {kpis.totalAlerts}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('consolidation')}
            className={cn(
              'flex items-center gap-2 py-3 text-xs font-medium transition-all cursor-pointer whitespace-nowrap border-b-2',
              activeTab === 'consolidation'
                ? 'border-primary text-primary font-bold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Container className="w-4 h-4" />
            <span>Consolidação de Contêiner (Smart Top-Up)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sku')}
            className={cn(
              'flex items-center gap-2 py-3 text-xs font-medium transition-all cursor-pointer whitespace-nowrap border-b-2',
              activeTab === 'sku'
                ? 'border-primary text-primary font-bold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Projeção Consultiva por SKU</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('promo')}
            className={cn(
              'flex items-center gap-2 py-3 text-xs font-medium transition-all cursor-pointer whitespace-nowrap border-b-2',
              activeTab === 'promo'
                ? 'border-primary text-primary font-bold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Tag className="w-4 h-4" />
            <span>Cenários Promocionais (What-If)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shadow')}
            className={cn(
              'flex items-center gap-2 py-3 text-xs font-medium transition-all cursor-pointer whitespace-nowrap border-b-2',
              activeTab === 'shadow'
                ? 'border-primary text-primary font-bold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Activity className="w-4 h-4" />
            <span>Auditoria Shadow Mode & Drift</span>
          </button>
        </div>
      </div>

      {/* ── Active Tab Content ── */}
      <div>
        {activeTab === 'alerts' && (
          <InventoryAlertsTable
            alerts={alerts}
            isLoading={isLoading}
            onRefresh={fetchAlerts}
            staleSkusCount={staleSkusCount}
          />
        )}

        {activeTab === 'consolidation' && <ContainerConsolidationSimulator />}

        {activeTab === 'sku' && <SkuForecastViewer />}

        {activeTab === 'promo' && <PromotionalScenarioSimulator />}

        {activeTab === 'shadow' && <ShadowAccuracyViewer />}
      </div>
    </PageShell>
  );
}

