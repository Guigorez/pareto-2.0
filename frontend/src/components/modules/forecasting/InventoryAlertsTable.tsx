'use client';

import React, { useState } from 'react';
import { 
  AlertTriangle, 
  AlertCircle, 
  CheckCircle2, 
  Search, 
  RefreshCw, 
  Check, 
  Info, 
  DatabaseZap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { ForecastAlert, acknowledgeForecastAlert, scanInventoryHealth } from '@/api/forecasting';
import { cn } from '@/lib/utils';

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
        <div className="flex items-start gap-3 p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200">
          <DatabaseZap className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="text-xs space-y-0.5">
            <span className="font-bold">
              Telemetria de Estoque: {staleSkusCount} {staleSkusCount === 1 ? 'SKU possui' : 'SKUs possuem'} snapshot defasado (&gt;48h sem sync ERP)
            </span>
            <p className="text-amber-800/80 dark:text-amber-300/80">
              O motor calibrou a confiabilidade desses itens como <code className="px-1 py-0.5 rounded bg-amber-500/20 font-bold">low</code> para prevenir falsos alarmes de ruptura de importação. Confirme a contagem física antes de gerar pedidos.
            </p>
          </div>
        </div>
      )}

      {/* ── Toolbar: Search, Filters & Action Button ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-lg border border-border">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por SKU ou descrição do produto..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 pl-8 text-xs bg-muted/20 border-border"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Severity Filters */}
          <div className="flex h-8 items-center p-0.5 rounded-lg border border-border bg-muted/30 text-xs">
            <button
              type="button"
              onClick={() => setSeverityFilter('all')}
              className={cn(
                'h-full px-2.5 text-xs font-medium rounded-md transition-all cursor-pointer inline-flex items-center justify-center',
                severityFilter === 'all'
                  ? 'bg-card text-foreground font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Todos ({alerts.length})
            </button>
            <button
              type="button"
              onClick={() => setSeverityFilter('critical')}
              className={cn(
                'h-full px-2.5 text-xs font-medium rounded-md transition-all cursor-pointer inline-flex items-center justify-center gap-1',
                severityFilter === 'critical'
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <AlertCircle className="w-3 h-3 text-rose-600" />
              <span>Críticos</span>
            </button>
            <button
              type="button"
              onClick={() => setSeverityFilter('warning')}
              className={cn(
                'h-full px-2.5 text-xs font-medium rounded-md transition-all cursor-pointer inline-flex items-center justify-center gap-1',
                severityFilter === 'warning'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <AlertTriangle className="w-3 h-3 text-amber-600" />
              <span>Atenção</span>
            </button>
            {staleSkusCount > 0 && (
              <button
                type="button"
                onClick={() => setSeverityFilter('stale')}
                className={cn(
                  'h-full px-2.5 text-xs font-medium rounded-md transition-all cursor-pointer inline-flex items-center justify-center gap-1',
                  severityFilter === 'stale'
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <DatabaseZap className="w-3 h-3 text-amber-600" />
                <span>Defasados ({staleSkusCount})</span>
              </button>
            )}
          </div>

          {/* Trigger Scan Button */}
          <Button
            size="sm"
            variant="outline"
            disabled={isScanning || isLoading}
            onClick={handleTriggerScan}
            className="h-8 px-3 text-xs font-medium gap-1.5 cursor-pointer bg-card"
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-muted-foreground', isScanning && 'animate-spin')} />
            <span>{isScanning ? 'Auditando...' : 'Reescanear'}</span>
          </Button>
        </div>
      </div>

      {/* ── Table Container ── */}
      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/20 font-semibold text-muted-foreground">
                <th className="py-2.5 px-3">Severidade / SKU</th>
                <th className="py-2.5 px-3">Produto</th>
                <th className="py-2.5 px-3 text-right">Estoque Físico</th>
                <th className="py-2.5 px-3 text-right">Inbound (Trânsito)</th>
                <th className="py-2.5 px-3 text-right">Demanda Semanal</th>
                <th className="py-2.5 px-3 text-right">Cobertura</th>
                <th className="py-2.5 px-3 text-right">Impacto Financeiro</th>
                <th className="py-2.5 px-3">Confiança</th>
                <th className="py-2.5 px-3">Diagnóstico & Ação Sugerida</th>
                <th className="py-2.5 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-muted-foreground">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                    <span>Carregando auditoria de estoque...</span>
                  </td>
                </tr>
              ) : filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-muted-foreground">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
                    <span className="font-medium text-foreground">Nenhum alerta pendente para os filtros selecionados!</span>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Os estoques avaliados estão dentro da faixa saudável de cobertura.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((alert) => {
                  const isCritical = alert.severity === 'critical';
                  const isWarning = alert.severity === 'warning';
                  const isStale = alert.suggested_action.includes('AVISO: SNAPSHOT DEFASADO');
                  const isOverstock = alert.alert_type === 'overstock' || alert.alert_type === 'dead_stock';

                  return (
                    <tr
                      key={alert.id}
                      className={cn(
                        'hover:bg-muted/10 transition-colors',
                        isCritical && 'bg-rose-500/[0.02]',
                        isStale && 'bg-amber-500/[0.02]'
                      )}
                    >
                      {/* Severidade & SKU */}
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold tracking-tight w-fit',
                              isCritical
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                                : isWarning
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                                : 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/20'
                            )}
                          >
                            {isCritical ? (
                              <AlertCircle className="w-2.5 h-2.5 text-rose-600" />
                            ) : isWarning ? (
                              <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
                            ) : (
                              <Info className="w-2.5 h-2.5 text-blue-600" />
                            )}
                            {alert.severity.toUpperCase()}
                          </span>
                          <span className="font-mono font-bold text-foreground text-xs">{alert.sku}</span>
                        </div>
                      </td>

                      {/* Produto */}
                      <td className="py-3 px-3 align-top max-w-[200px]">
                        <span className="font-medium text-foreground line-clamp-2" title={alert.product_name}>
                          {alert.product_name}
                        </span>
                        <span className="text-[10px] text-muted-foreground uppercase tracking-wider block mt-0.5">
                          {alert.alert_type.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Estoque Físico */}
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                        <span className={cn('font-bold', alert.current_stock === 0 ? 'text-rose-600 font-extrabold' : 'text-foreground')}>
                          {alert.current_stock.toLocaleString('pt-BR')}
                        </span>
                        <span className="text-[10px] text-muted-foreground block">un</span>
                      </td>

                      {/* Inbound */}
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                        <span className={cn('font-medium', alert.inbound_stock > 0 ? 'text-emerald-600 font-bold' : 'text-muted-foreground')}>
                          {alert.inbound_stock > 0 ? `+${alert.inbound_stock.toLocaleString('pt-BR')}` : '-'}
                        </span>
                        {alert.inbound_stock > 0 && <span className="text-[10px] text-emerald-600/70 block">em pedido</span>}
                      </td>

                      {/* Demanda Semanal */}
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                        <span className="font-semibold text-foreground">
                          {alert.projected_weekly_demand > 0 ? alert.projected_weekly_demand.toFixed(1) : '0'}
                        </span>
                        <span className="text-[10px] text-muted-foreground block">un/sem</span>
                      </td>

                      {/* Cobertura */}
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums">
                        <span
                          className={cn(
                            'font-bold',
                            alert.coverage_days <= 14
                              ? 'text-rose-600 font-extrabold'
                              : alert.coverage_days <= 30
                              ? 'text-amber-600'
                              : alert.coverage_days >= 180
                              ? 'text-purple-600'
                              : 'text-foreground'
                          )}
                        >
                          {alert.coverage_days >= 999 ? '> 1 ano' : `${Math.round(alert.coverage_days)} dias`}
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          {(alert.coverage_days / 7).toFixed(1)} sem
                        </span>
                      </td>

                      {/* Impacto Financeiro */}
                      <td className="py-3 px-3 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={cn(
                            'font-bold',
                            isCritical ? 'text-rose-600' : isOverstock ? 'text-purple-600' : 'text-foreground'
                          )}
                        >
                          {fmtBrl(alert.financial_impact)}
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          {isOverstock ? 'capital parado' : 'receita em risco'}
                        </span>
                      </td>

                      {/* Confiança dos Dados (Gate 2 & 8) */}
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1',
                            alert.data_confidence === 'high'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : alert.data_confidence === 'medium'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                              : 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                          )}
                        >
                          {alert.data_confidence === 'low' && <DatabaseZap className="w-2.5 h-2.5 text-amber-600" />}
                          {(alert.data_confidence || 'low').toUpperCase()}
                        </span>
                      </td>

                      {/* Diagnóstico & Ação Sugerida */}
                      <td className="py-3 px-3 align-top max-w-[320px]">
                        <p className="text-[11px] text-foreground/90 leading-snug">
                          {alert.suggested_action}
                        </p>
                      </td>

                      {/* Status & Acknowledge Action */}
                      <td className="py-3 px-3 align-top text-center whitespace-nowrap">
                        {alert.status === 'acknowledged' ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                            <Check className="w-3.5 h-3.5" />
                            <span>Reconhecido</span>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={acknowledgingId === alert.id}
                            onClick={() => handleAcknowledge(alert.id)}
                            className="h-8 px-2.5 text-xs font-semibold hover:bg-emerald-500/10 hover:text-emerald-700 hover:border-emerald-500/30 cursor-pointer"
                          >
                            {acknowledgingId === alert.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              'Ciente'
                            )}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
