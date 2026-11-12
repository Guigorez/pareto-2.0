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
import { Badge } from '@/components/ui/badge';
import { UnderlineTabs } from '@/components/ui/tabs';
import { getForecastAlerts, ForecastAlert, scanInventoryHealth } from '@/api/forecasting';
import { InventoryAlertsTable } from './InventoryAlertsTable';
import { ContainerConsolidationSimulator } from './ContainerConsolidationSimulator';
import { SkuForecastViewer } from './SkuForecastViewer';
import { PromotionalScenarioSimulator } from './PromotionalScenarioSimulator';
import { ShadowAccuracyViewer } from './ShadowAccuracyViewer';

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
        subtitle="Monitoramento de ruptura, cobertura, consolidação marítima e auditoria ex-post."
      />

      {/* ── Top KPI Grid ── */}
      <KpiGrid cols={4}>
        <KpiCard
          title="Receita em Risco (Ruptura)"
          value={fmtBrl(kpis.revenueAtRisk)}
          subtitle={`${kpis.criticalCount} SKUs em ruptura iminente`}
        />
        <KpiCard
          title="Capital Ocioso (Excesso)"
          value={fmtBrl(kpis.idleCapitalAtRisk)}
          subtitle="Cobertura > 180 dias ou sem giro"
        />
        <KpiCard
          title="Alertas de Inventário"
          value={`${kpis.totalAlerts} Ativos`}
          subtitle={`${kpis.criticalCount} críticos · ${kpis.warningCount} atenção`}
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
            staleSkusCount > 0 ? (
              <Badge variant="amber" size="xs" dot>
                Gate 2
              </Badge>
            ) : undefined
          }
        />
      </KpiGrid>

      {/* ── Tabs Navigation Bar ── */}
      <UnderlineTabs
        layoutId="forecasting-tabs"
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as typeof activeTab)}
        tabs={[
          {
            id: 'alerts',
            label: 'Alertas de Estoque & Ruptura',
            icon: ShieldAlert,
            count: kpis.totalAlerts > 0 ? kpis.totalAlerts : null,
          },
          {
            id: 'consolidation',
            label: 'Consolidação de Contêiner (Smart Top-Up)',
            icon: Container,
          },
          {
            id: 'sku',
            label: 'Projeção Consultiva por SKU',
            icon: TrendingUp,
          },
          {
            id: 'promo',
            label: 'Cenários Promocionais (What-If)',
            icon: Tag,
          },
          {
            id: 'shadow',
            label: 'Auditoria Shadow Mode & Drift',
            icon: Activity,
          },
        ]}
      />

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

