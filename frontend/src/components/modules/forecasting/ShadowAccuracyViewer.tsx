'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Play,
  Layers,
  Loader2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KpiCard, KpiGrid, DataTableShell } from '@/components/layout/page';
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

  const driftSeverityLabel =
    auditData?.drift_severity === 'critical'
      ? 'crítico'
      : auditData?.drift_severity === 'warning'
      ? 'moderado'
      : auditData?.drift_severity || 'estável';

  return (
    <div className="space-y-6">
      {/* ── Header Toolbar & Summary ── */}
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-4 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-4">
          <div className="flex items-start gap-2.5">
            <Activity className="w-4 h-4 text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Auditoria de acurácia realizada e drift (Shadow Mode)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Gate 7 e 8: comparação ex-post entre previsões históricas e vendas reais realizadas no ERP.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Janela:</span>
              <Select
                value={String(lookbackDays)}
                onValueChange={(val) => setLookbackDays(Number(val))}
              >
                <SelectTrigger size="sm" className="h-8 text-xs min-w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30" className="text-xs">Últimos 30 dias</SelectItem>
                  <SelectItem value="60" className="text-xs">Últimos 60 dias</SelectItem>
                  <SelectItem value="90" className="text-xs">Últimos 90 dias</SelectItem>
                  <SelectItem value="180" className="text-xs">Últimos 180 dias</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchAccuracyData(lookbackDays)}
              disabled={isLoading || isAuditing}
              className="h-8 gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5 text-zinc-500', isLoading && 'animate-spin')} />
              <span>Atualizar</span>
            </Button>

            <Button
              size="sm"
              onClick={handleRunAudit}
              disabled={isLoading || isAuditing}
              className="h-8 gap-1.5"
            >
              {isAuditing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{isAuditing ? 'Auditando...' : 'Executar Auditoria Ex-Post'}</span>
            </Button>
          </div>
        </div>

        {/* ── Realized KPI Metrics ── */}
        <KpiGrid className="mb-0" cols={4}>
          <KpiCard
            title="WAPE realizado"
            value={fmtPct(auditData?.realized_wape)}
            animateValue={false}
            isLoading={isLoading}
            subtitle="Erro ponderado realizado vs real"
          />
          <KpiCard
            title="Viés realizado (Bias)"
            value={
              auditData?.realized_bias != null
                ? `${auditData.realized_bias > 0 ? '+' : ''}${(auditData.realized_bias * 100).toFixed(1)}%`
                : '—'
            }
            animateValue={false}
            isLoading={isLoading}
            subtitle={
              (auditData?.realized_bias || 0) > 0.2
                ? 'Superestimação (risco de excesso)'
                : (auditData?.realized_bias || 0) < -0.2
                ? 'Subestimação (risco de ruptura)'
                : 'Dentro da tolerância (±20%)'
            }
          />
          <KpiCard
            title="Cobertura P10–P90"
            value={fmtPct(auditData?.quantile_coverage_80)}
            animateValue={false}
            isLoading={isLoading}
            subtitle="Meta nominal: 80% dos pontos"
          />
          <KpiCard
            title="Pontos e volume auditados"
            value={`${auditData?.total_points_evaluated || 0} pts`}
            animateValue={false}
            isLoading={isLoading}
            subtitle={
              auditData ? `${auditData.total_actual_units.toLocaleString('pt-BR')} un. vendidas` : '—'
            }
          />
        </KpiGrid>

        {/* ── Drift Status Banner ── */}
        {auditData && (
          <div
            className={cn(
              'p-3.5 rounded-xl border flex items-start gap-3',
              auditData.drift_detected
                ? auditData.drift_severity === 'critical'
                  ? 'bg-rose-500/10 border-rose-500/25 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
            )}
          >
            {auditData.drift_detected ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1">
              <div className="font-semibold flex items-center gap-2 flex-wrap">
                <span>
                  {auditData.drift_detected
                    ? `Alerta de drift ${driftSeverityLabel}`
                    : 'Modelos estáveis em Shadow Mode'}
                </span>
                <Badge
                  variant={
                    auditData.drift_detected
                      ? auditData.drift_severity === 'critical'
                        ? 'rose'
                        : 'amber'
                      : 'emerald'
                  }
                  size="xs"
                  dot
                >
                  {auditData.drift_detected ? 'Revisão recomendada' : 'Calibração OK'}
                </Badge>
              </div>
              <p className="opacity-90 leading-relaxed">{auditData.drift_summary}</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Per-SKU Accuracy Breakdown Table ── */}
      <DataTableShell
        title={
          <span className="inline-flex items-center gap-2">
            <Layers className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <span>Desempenho realizado por SKU no Shadow Mode</span>
          </span>
        }
        count={<Badge variant="zinc" size="xs">{auditData?.sku_metrics.length || 0} SKUs</Badge>}
        isLoading={isLoading}
        loadingRows={5}
        loadingCols={7}
        isEmpty={!isLoading && (!auditData || auditData.sku_metrics.length === 0)}
        emptyTitle="Nenhum SKU avaliado na janela selecionada"
        emptyDescription="Execute uma auditoria ex-post após registrar previsões para comparar o drift."
      >
        <div className="overflow-x-auto">
          <Table className="w-full text-xs text-left border-collapse">
            <TableHeader>
              <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <TableHead className="py-2.5 px-4">SKU</TableHead>
                <TableHead className="py-2.5 px-4 text-right">Períodos concluídos</TableHead>
                <TableHead className="py-2.5 px-4 text-right">Vendas reais (un.)</TableHead>
                <TableHead className="py-2.5 px-4 text-right">Forecast projetado (un.)</TableHead>
                <TableHead className="py-2.5 px-4 text-right">WAPE realizado</TableHead>
                <TableHead className="py-2.5 px-4 text-right">Viés (Bias)</TableHead>
                <TableHead className="py-2.5 px-4 text-center">Status de drift</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 font-mono tabular-nums">
              {auditData?.sku_metrics.map((item) => (
                <TableRow key={item.sku} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                  <TableCell className="py-2.5 px-4 font-semibold text-zinc-950 dark:text-zinc-50">
                    {item.sku}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right text-zinc-500 dark:text-zinc-400">
                    {item.points_count}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right font-medium text-zinc-950 dark:text-zinc-50">
                    {item.actual_units.toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right text-zinc-500 dark:text-zinc-400">
                    {item.forecast_units.toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right">
                    <Badge variant="zinc" size="xs">
                      {fmtPct(item.wape)}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right">
                    <Badge
                      variant={
                        item.bias > 0.25 ? 'amber' : item.bias < -0.25 ? 'rose' : 'emerald'
                      }
                      size="xs"
                    >
                      {item.bias > 0 ? '+' : ''}
                      {(item.bias * 100).toFixed(1)}%
                    </Badge>
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-center">
                    {item.drift_status === 'overforecasting' && (
                      <Badge variant="amber" size="xs" dot>
                        Superestimação
                      </Badge>
                    )}
                    {item.drift_status === 'underforecasting' && (
                      <Badge variant="rose" size="xs" dot>
                        Subestimação
                      </Badge>
                    )}
                    {item.drift_status === 'stable' && (
                      <Badge variant="emerald" size="xs" dot>
                        Estável
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DataTableShell>
    </div>
  );
}
