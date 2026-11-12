'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from 'react';
import { 
  AlertTriangle, 
  AlertCircle, 
  CheckCircle2, 
  Search, 
  RefreshCw, 
  Check, 
  DatabaseZap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { DataTableShell } from '@/components/layout/page';
import { toast } from 'sonner';
import { ForecastAlert, acknowledgeForecastAlert, scanInventoryHealth } from '@/api/forecasting';
import { cn } from '@/lib/utils';

const ALERT_TYPE_LABELS: Record<string, string> = {
  stockout_risk: 'Ruptura iminente',
  stockout: 'Ruptura de estoque',
  low_coverage: 'Cobertura baixa',
  overstock: 'Excesso de estoque',
  dead_stock: 'Sem giro',
  reorder_point: 'Ponto de pedido',
};

const SEVERITY_BADGE_MAP: Record<string, { label: string; variant: 'rose' | 'amber' | 'indigo' }> = {
  critical: { label: 'Crítico', variant: 'rose' },
  warning: { label: 'Atenção', variant: 'amber' },
  info: { label: 'Info', variant: 'indigo' },
};

const CONFIDENCE_BADGE_MAP: Record<string, { label: string; variant: 'emerald' | 'indigo' | 'amber' }> = {
  high: { label: 'Alta', variant: 'emerald' },
  medium: { label: 'Média', variant: 'indigo' },
  low: { label: 'Baixa', variant: 'amber' },
};

interface InventoryAlertsTableProps {
  alerts: ForecastAlert[];
  isLoading: boolean;
  onRefresh: () => void;
  staleSkusCount?: number;
}

export function InventoryAlertsTable({
  alerts,
  isLoading,
  onRefresh,
  staleSkusCount = 0,
}: InventoryAlertsTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info' | 'stale'>('all');
  const [acknowledgingId, setAcknowledgingId] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const fmtBrl = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  const filteredAlerts = alerts.filter((alert) => {
    const matchesSearch =
      alert.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      alert.product_name.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (severityFilter === 'critical') return alert.severity === 'critical';
    if (severityFilter === 'warning') return alert.severity === 'warning';
    if (severityFilter === 'info') return alert.severity === 'info';
    if (severityFilter === 'stale') return alert.suggested_action.includes('AVISO: SNAPSHOT DEFASADO');

    return true;
  });

  const handleAcknowledge = async (alertId: number) => {
    setAcknowledgingId(alertId);
    try {
      await acknowledgeForecastAlert(alertId, 'Reconhecido pelo comprador no painel de forecasting');
      toast.success('Alerta reconhecido com sucesso!');
      onRefresh();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao reconhecer o alerta.');
    } finally {
      setAcknowledgingId(null);
    }
  };

  const handleTriggerScan = async () => {
    setIsScanning(true);
    try {
      const summary = await scanInventoryHealth();
      toast.success(
        `Auditoria concluída! ${summary.alerts_count} alertas atualizados (${summary.critical_alerts} críticos).`
      );
      onRefresh();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao disparar varredura de inventário.');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Aviso Proativo de Snapshots Defasados (Gate 2 Hardening) ── */}
      {staleSkusCount > 0 && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200">
          <DatabaseZap className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="text-xs space-y-0.5">
            <span className="font-semibold">
              Telemetria de estoque: {staleSkusCount} {staleSkusCount === 1 ? 'SKU possui' : 'SKUs possuem'} snapshot defasado (&gt;48h sem sync ERP)
            </span>
            <p className="text-amber-800/80 dark:text-amber-300/80 leading-relaxed">
              O motor calibrou a confiabilidade desses itens como{' '}
              <Badge variant="amber" size="xs" className="mx-0.5">
                Baixa
              </Badge>{' '}
              para prevenir falsos alarmes de ruptura de importação. Confirme a contagem física antes de gerar pedidos.
            </p>
          </div>
        </div>
      )}

      {/* ── Alerts Data Table Shell ── */}
      <DataTableShell
        title="Alertas de inventário e cobertura"
        subtitle="Priorização por severidade, cobertura atual e risco financeiro."
        count={<Badge variant="zinc" size="xs">{filteredAlerts.length}</Badge>}
        isLoading={isLoading}
        loadingRows={6}
        loadingCols={10}
        isEmpty={!isLoading && filteredAlerts.length === 0}
        emptyIcon={<CheckCircle2 className="text-emerald-600 dark:text-emerald-400" />}
        emptyTitle="Nenhum alerta pendente para os filtros selecionados"
        emptyDescription="Os estoques avaliados estão dentro da faixa saudável de cobertura."
        toolbar={
          <>
            <div className="relative w-full sm:max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <Input
                placeholder="Buscar por SKU ou produto..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <SegmentedControl
                size="sm"
                layoutId="inventory-alerts-filter"
                value={severityFilter}
                onChange={(val) => setSeverityFilter(val as typeof severityFilter)}
                items={[
                  {
                    id: 'all',
                    label: 'Todos',
                    badge: (
                      <Badge variant="zinc" size="xs">
                        {alerts.length}
                      </Badge>
                    ),
                  },
                  {
                    id: 'critical',
                    label: 'Críticos',
                    icon: AlertCircle,
                  },
                  {
                    id: 'warning',
                    label: 'Atenção',
                    icon: AlertTriangle,
                  },
                  ...(staleSkusCount > 0
                    ? [
                        {
                          id: 'stale',
                          label: 'Defasados',
                          icon: DatabaseZap,
                          badge: (
                            <Badge variant="amber" size="xs">
                              {staleSkusCount}
                            </Badge>
                          ),
                        },
                      ]
                    : []),
                ]}
              />

              <Button
                size="sm"
                variant="outline"
                disabled={isScanning || isLoading}
                onClick={handleTriggerScan}
                className="h-8 gap-1.5"
              >
                <RefreshCw className={cn('w-3.5 h-3.5 text-zinc-500', isScanning && 'animate-spin')} />
                <span>{isScanning ? 'Auditando...' : 'Reescanear'}</span>
              </Button>
            </div>
          </>
        }
      >
        <div className="overflow-x-auto">
          <Table className="w-full text-left border-collapse text-xs">
            <TableHeader>
              <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <TableHead className="py-2.5 px-4">Severidade / SKU</TableHead>
                <TableHead className="py-2.5 px-3">Produto</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Estoque físico</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Em trânsito</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Demanda semanal</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Cobertura</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Impacto financeiro</TableHead>
                <TableHead className="py-2.5 px-3">Confiança</TableHead>
                <TableHead className="py-2.5 px-3">Diagnóstico e ação sugerida</TableHead>
                <TableHead className="py-2.5 px-4 text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {filteredAlerts.map((alert) => {
                const isCritical = alert.severity === 'critical';
                const isStale = alert.suggested_action.includes('AVISO: SNAPSHOT DEFASADO');
                const isOverstock = alert.alert_type === 'overstock' || alert.alert_type === 'dead_stock';
                const severityMeta = SEVERITY_BADGE_MAP[alert.severity] || { label: alert.severity, variant: 'indigo' as const };
                const confidenceKey = alert.data_confidence || 'low';
                const confidenceMeta = CONFIDENCE_BADGE_MAP[confidenceKey] || CONFIDENCE_BADGE_MAP.low;
                const alertTypeLabel =
                  ALERT_TYPE_LABELS[alert.alert_type] ||
                  alert.alert_type.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

                return (
                  <TableRow
                    key={alert.id}
                    className={cn(
                      'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors',
                      isCritical && 'bg-rose-500/[0.02]',
                      isStale && !isCritical && 'bg-amber-500/[0.02]'
                    )}
                  >
                    {/* Severidade & SKU */}
                    <TableCell className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="flex flex-col gap-1.5">
                        <Badge variant={severityMeta.variant} size="xs" dot>
                          {severityMeta.label}
                        </Badge>
                        <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 text-xs">
                          {alert.sku}
                        </span>
                      </div>
                    </TableCell>

                    {/* Produto */}
                    <TableCell className="py-3 px-3 align-top max-w-[210px]">
                      <span className="font-medium text-zinc-950 dark:text-zinc-50 line-clamp-2" title={alert.product_name}>
                        {alert.product_name}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block mt-0.5">
                        {alertTypeLabel}
                      </span>
                    </TableCell>

                    {/* Estoque Físico */}
                    <TableCell className="py-3 px-3 align-top text-right font-mono tabular-nums">
                      <span
                        className={cn(
                          'font-semibold',
                          alert.current_stock === 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-zinc-950 dark:text-zinc-50'
                        )}
                      >
                        {alert.current_stock.toLocaleString('pt-BR')}
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">un</span>
                    </TableCell>

                    {/* Inbound */}
                    <TableCell className="py-3 px-3 align-top text-right font-mono tabular-nums">
                      <span
                        className={cn(
                          'font-medium',
                          alert.inbound_stock > 0
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-zinc-400 dark:text-zinc-500'
                        )}
                      >
                        {alert.inbound_stock > 0 ? `+${alert.inbound_stock.toLocaleString('pt-BR')}` : '—'}
                      </span>
                      {alert.inbound_stock > 0 && (
                        <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 block">
                          em pedido
                        </span>
                      )}
                    </TableCell>

                    {/* Demanda Semanal */}
                    <TableCell className="py-3 px-3 align-top text-right font-mono tabular-nums">
                      <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                        {alert.projected_weekly_demand > 0 ? alert.projected_weekly_demand.toFixed(1) : '0'}
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">un/sem</span>
                    </TableCell>

                    {/* Cobertura */}
                    <TableCell className="py-3 px-3 align-top text-right font-mono tabular-nums">
                      <span
                        className={cn(
                          'font-semibold',
                          alert.coverage_days <= 14
                            ? 'text-rose-600 dark:text-rose-400'
                            : alert.coverage_days <= 30
                            ? 'text-amber-600 dark:text-amber-400'
                            : alert.coverage_days >= 180
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-zinc-950 dark:text-zinc-50'
                        )}
                      >
                        {alert.coverage_days >= 999 ? '> 1 ano' : `${Math.round(alert.coverage_days)} dias`}
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                        {(alert.coverage_days / 7).toFixed(1)} sem
                      </span>
                    </TableCell>

                    {/* Impacto Financeiro */}
                    <TableCell className="py-3 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={cn(
                          'font-semibold',
                          isCritical
                            ? 'text-rose-600 dark:text-rose-400'
                            : isOverstock
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-zinc-950 dark:text-zinc-50'
                        )}
                      >
                        {fmtBrl(alert.financial_impact)}
                      </span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block">
                        {isOverstock ? 'capital parado' : 'receita em risco'}
                      </span>
                    </TableCell>

                    {/* Confiança dos Dados (Gate 2 & 8) */}
                    <TableCell className="py-3 px-3 align-top whitespace-nowrap">
                      <Badge variant={confidenceMeta.variant} size="xs" dot>
                        {confidenceMeta.label}
                      </Badge>
                    </TableCell>

                    {/* Diagnóstico & Ação Sugerida */}
                    <TableCell className="py-3 px-3 align-top max-w-[320px]">
                      <p className="text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {alert.suggested_action}
                      </p>
                    </TableCell>

                    {/* Status & Acknowledge Action */}
                    <TableCell className="py-3 px-4 align-top text-center whitespace-nowrap">
                      {alert.status === 'acknowledged' ? (
                        <Badge variant="emerald" size="xs">
                          <Check className="w-3 h-3" />
                          <span>Reconhecido</span>
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={acknowledgingId === alert.id}
                          onClick={() => handleAcknowledge(alert.id)}
                          className="h-8 px-2.5 text-xs hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300 hover:border-emerald-500/30"
                        >
                          {acknowledgingId === alert.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            'Ciente'
                          )}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DataTableShell>
    </div>
  );
}
