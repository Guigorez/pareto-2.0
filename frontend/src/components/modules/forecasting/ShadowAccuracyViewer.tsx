'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Play,
  Layers,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  getShadowAccuracyAudit,
  runShadowAccuracyAudit,
  ShadowAccuracyAuditResponse,
} from '@/api/forecasting';
import { cn } from '@/lib/utils';

export function ShadowAccuracyViewer() {
  const [auditData, setAuditData] = useState<ShadowAccuracyAuditResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuditing, setIsAuditing] = useState(false);
  const [lookbackDays, setLookbackDays] = useState(90);

  const fetchAccuracyData = useCallback(async (days: number = 90) => {
    setIsLoading(true);
    try {
      const data = await getShadowAccuracyAudit(days);
      setAuditData(data);
    } catch (error) {
      console.error('Failed to load shadow accuracy audit', error);
      // Fallback: trigger audit run if not initialized
      try {
        const runData = await runShadowAccuracyAudit(days);
        setAuditData(runData);
      } catch (err) {
        console.error('Failed to run fallback audit', err);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccuracyData(lookbackDays);
  }, [fetchAccuracyData, lookbackDays]);

  const handleRunAudit = async () => {
    setIsAuditing(true);
    try {
      const data = await runShadowAccuracyAudit(lookbackDays);
      setAuditData(data);
      toast.success('Auditoria de acurácia realizada e drift concluída com sucesso!');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao executar auditoria de acurácia em shadow mode.');
    } finally {
      setIsAuditing(false);
    }
  };

  const fmtPct = (val?: number | null) =>
    val != null ? `${(val * 100).toFixed(1)}%` : '—';

  return (
    <div className="space-y-6">
      {/* ── Header Toolbar ── */}
      <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-4 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Auditoria de Acurácia Realizada & Drift (Shadow Mode)
              </h3>
              <p className="text-xs text-muted-foreground">
                Gate 7 & 8: Comparação ex-post entre pontos de previsão gerados no passado e vendas reais realizadas no ERP.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Janela:</span>
              <select
                value={lookbackDays}
                onChange={(e) => setLookbackDays(Number(e.target.value))}
                className="bg-muted text-foreground px-2 py-1 rounded text-xs border border-border"
              >
                <option value={30}>Últimos 30 dias</option>
                <option value={60}>Últimos 60 dias</option>
                <option value={90}>Últimos 90 dias</option>
                <option value={180}>Últimos 180 dias</option>
              </select>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchAccuracyData(lookbackDays)}
              disabled={isLoading || isAuditing}
              className="text-xs flex items-center gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
              Atualizar
            </Button>

            <Button
              size="sm"
              onClick={handleRunAudit}
              disabled={isLoading || isAuditing}
              className="text-xs flex items-center gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
            >
              <Play className={cn('w-3.5 h-3.5', isAuditing && 'animate-pulse')} />
              {isAuditing ? 'Auditando...' : 'Executar Auditoria Ex-Post'}
            </Button>
          </div>
        </div>

        {/* ── Realized KPI Metrics ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-muted/40 p-3 rounded-md border border-border/40">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              WAPE Realizado
            </span>
            <div className="text-xl font-bold text-foreground mt-1 font-mono">
              {fmtPct(auditData?.realized_wape)}
            </div>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              Erro ponderado realizado vs real
            </span>
          </div>

          <div className="bg-muted/40 p-3 rounded-md border border-border/40">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Viés Realizado (Bias)
            </span>
            <div
              className={cn(
                'text-xl font-bold mt-1 font-mono',
                (auditData?.realized_bias || 0) > 0.2
                  ? 'text-amber-500'
                  : (auditData?.realized_bias || 0) < -0.2
                  ? 'text-red-500'
                  : 'text-emerald-500'
              )}
            >
              {auditData?.realized_bias != null
                ? `${auditData.realized_bias > 0 ? '+' : ''}${(auditData.realized_bias * 100).toFixed(1)}%`
                : '—'}
            </div>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              {(auditData?.realized_bias || 0) > 0.2
                ? 'Superestimação (risco excesso)'
                : (auditData?.realized_bias || 0) < -0.2
                ? 'Subestimação (risco ruptura)'
                : 'Dentro da tolerância (±20%)'}
            </span>
          </div>

          <div className="bg-muted/40 p-3 rounded-md border border-border/40">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Cobertura P10–P90
            </span>
            <div className="text-xl font-bold text-foreground mt-1 font-mono">
              {fmtPct(auditData?.quantile_coverage_80)}
            </div>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              Meta nominal: 80% dos pontos
            </span>
          </div>

          <div className="bg-muted/40 p-3 rounded-md border border-border/40">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block">
              Pontos & Volume Auditados
            </span>
            <div className="text-xl font-bold text-foreground mt-1 font-mono">
              {auditData?.total_points_evaluated || 0} pts
            </div>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              {auditData ? `${auditData.total_actual_units.toLocaleString('pt-BR')} un. vendidas` : '—'}
            </span>
          </div>
        </div>

        {/* ── Drift Status Banner ── */}
        {auditData && (
          <div
            className={cn(
              'p-3 rounded-md border flex items-start gap-3',
              auditData.drift_detected
                ? auditData.drift_severity === 'critical'
                  ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            )}
          >
            {auditData.drift_detected ? (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1">
              <div className="font-semibold flex items-center gap-2">
                <span>
                  {auditData.drift_detected
                    ? `Alerta de Drift ${auditData.drift_severity.toUpperCase()}`
                    : 'Modelos Estáveis em Shadow Mode'}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full border bg-background/50 font-mono">
                  {auditData.drift_detected ? 'REVISÃO RECOMENDADA' : 'CALIBRAÇÃO OK'}
                </span>
              </div>
              <p className="opacity-90">{auditData.drift_summary}</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Per-SKU Accuracy Breakdown Table ── */}
      <div className="bg-card rounded-lg border border-border shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-border/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Desempenho Realizado por SKU no Shadow Mode
            </h4>
          </div>
          <span className="text-xs text-muted-foreground">
            {auditData?.sku_metrics.length || 0} SKUs auditados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/50 text-muted-foreground border-b border-border text-[11px] font-medium">
              <tr>
                <th className="py-2.5 px-4">SKU</th>
                <th className="py-2.5 px-4 text-right">Períodos Concluídos</th>
                <th className="py-2.5 px-4 text-right">Vendas Reais (un.)</th>
                <th className="py-2.5 px-4 text-right">Forecast Projetado (un.)</th>
                <th className="py-2.5 px-4 text-right">WAPE Realizado</th>
                <th className="py-2.5 px-4 text-right">Viés (Bias)</th>
                <th className="py-2.5 px-4 text-center">Status de Drift</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-mono">
              {!auditData || auditData.sku_metrics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground text-xs">
                    Nenhum SKU avaliado na janela selecionada. Execute uma auditoria ex-post após registrar previsões.
                  </td>
                </tr>
              ) : (
                auditData.sku_metrics.map((item) => (
                  <tr key={item.sku} className="hover:bg-muted/30 transition-colors">
                    <td className="py-2 px-4 font-semibold text-foreground">{item.sku}</td>
                    <td className="py-2 px-4 text-right text-muted-foreground">
                      {item.points_count}
                    </td>
                    <td className="py-2 px-4 text-right font-medium text-foreground">
                      {item.actual_units.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2 px-4 text-right text-muted-foreground">
                      {item.forecast_units.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2 px-4 text-right">
                      <span className="px-1.5 py-0.5 rounded bg-muted text-foreground">
                        {fmtPct(item.wape)}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right">
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded font-bold',
                          item.bias > 0.25
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : item.bias < -0.25
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {item.bias > 0 ? '+' : ''}
                        {(item.bias * 100).toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-2 px-4 text-center">
                      {item.drift_status === 'overforecasting' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-500 border border-amber-500/20">
                          Superestimação
                        </span>
                      )}
                      {item.drift_status === 'underforecasting' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-red-500/10 text-red-500 border border-red-500/20">
                          Subestimação
                        </span>
                      )}
                      {item.drift_status === 'stable' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          Estável
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
