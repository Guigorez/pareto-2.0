'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from 'react';
import {
  TrendingUp,
  Search,
  Play,
  Loader2,
} from 'lucide-react';
import { BareButton, Button } from "@/components/ui/button";
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KpiCard, KpiGrid, DataTableShell } from '@/components/layout/page';
import { toast } from 'sonner';
import { runForecast, ForecastRunResponse } from '@/api/forecasting';
import { cn } from '@/lib/utils';

const POPULAR_SKUS = ['5000', '5001', '5002', '5003', '5010', '5011', '5014', '5016'];

export function SkuForecastViewer() {
  const [sku, setSku] = useState('5000');
  const [horizon, setHorizon] = useState(12);
  const [provider, setProvider] = useState('ridge_arx');
  const [isLoading, setIsLoading] = useState(false);
  const [forecastResult, setForecastResult] = useState<ForecastRunResponse | null>(null);

  const handleRunForecast = async (selectedSku?: string) => {
    const targetSku = selectedSku || sku;
    if (!targetSku) return;

    setIsLoading(true);
    try {
      // Data range: 12 months historical window
      const today = new Date();
      const oneYearAgo = new Date();
      oneYearAgo.setDate(today.getDate() - 365);

      const response = await runForecast({
        sku: targetSku,
        start_date: oneYearAgo.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
        horizon: horizon,
        provider: provider,
        frequency: 'W',
        run_backtest: true,
      });

      setForecastResult(response);
      toast.success(`Previsão calculada para o SKU ${targetSku}!`);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao calcular previsão de demanda para o SKU selecionado.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Input Toolbar ── */}
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Projeção consultiva de demanda por SKU
            </h3>
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            Quantis P10 / P50 / P90 com desrepressão de vendas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* SKU Input */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Código do SKU
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <Input
                value={sku}
                onChange={(e) => setSku(e.target.value.trim())}
                placeholder="Ex: 5000"
                className="h-9 pl-8 text-xs font-mono font-semibold"
              />
            </div>
          </div>

          {/* Provedor / Modelo */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Modelo estatístico
            </label>
            <Select value={provider} onValueChange={setProvider}>
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue placeholder="Selecione o modelo..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ridge_arx" className="text-xs">Ridge ARX (Recomendado / Piloto Novoon)</SelectItem>
                <SelectItem value="adaptive_mean_reversion" className="text-xs">Adaptive Mean Reversion</SelectItem>
                <SelectItem value="moving_average" className="text-xs">Moving Average (Média Móvel)</SelectItem>
                <SelectItem value="ets" className="text-xs">ETS (Holt-Winters Exponencial)</SelectItem>
                <SelectItem value="croston_sba" className="text-xs">Croston SBA (Demanda Intermitente)</SelectItem>
                <SelectItem value="seasonal_naive" className="text-xs">Seasonal Naive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Horizonte em Semanas */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Horizonte de projeção
            </label>
            <div className="relative">
              <Input
                type="number"
                value={horizon}
                min={1}
                max={52}
                onChange={(e) => setHorizon(parseInt(e.target.value) || 12)}
                className="h-9 pr-16 text-xs font-mono tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 text-xs">
                semanas
              </span>
            </div>
          </div>

          {/* Botão de Previsão */}
          <div className="flex items-end">
            <Button
              size="sm"
              disabled={isLoading || !sku}
              onClick={() => handleRunForecast()}
              className="w-full h-9"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{isLoading ? 'Calculando...' : 'Gerar Projeção'}</span>
            </Button>
          </div>
        </div>

        {/* Quick SKU selector badges */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mr-1">SKUs piloto:</span>
          {POPULAR_SKUS.map((sampleSku) => (
            <BareButton
              key={sampleSku}
              type="button"
              onClick={() => {
                setSku(sampleSku);
                handleRunForecast(sampleSku);
              }}
              className={cn(
                'px-2 py-0.5 rounded-md text-[11px] font-mono transition-colors cursor-pointer border',
                sku === sampleSku
                  ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100 font-semibold'
                  : 'bg-zinc-50 text-zinc-600 border-zinc-200/80 hover:text-zinc-950 dark:bg-zinc-900/50 dark:text-zinc-400 dark:border-zinc-800/80 dark:hover:text-zinc-100'
              )}
            >
              {sampleSku}
            </BareButton>
          ))}
        </div>
      </div>

      {/* ── Resultado da Projeção ── */}
      {forecastResult && (
        <div className="space-y-5">
          {/* Métricas de Validação / Acurácia */}
          <KpiGrid className="mb-0" cols={4}>
            <KpiCard
              title="Modelo selecionado"
              value={forecastResult.provider}
              animateValue={false}
              subtitle="Frequência semanal"
            />
            <KpiCard
              title="WAPE (Backtest)"
              value={forecastResult.wape != null ? `${(forecastResult.wape * 100).toFixed(1)}%` : 'N/A'}
              animateValue={false}
              subtitle="Erro percentual ponderado"
            />
            <KpiCard
              title="MASE"
              value={forecastResult.mase != null ? forecastResult.mase.toFixed(2) : 'N/A'}
              animateValue={false}
              subtitle="Escala relativa ao baseline"
            />
            <KpiCard
              title="Demanda total projetada"
              value={`${Math.round(forecastResult.point_forecast.reduce((a, b) => a + b, 0)).toLocaleString('pt-BR')} un`}
              subtitle={`Próximas ${forecastResult.periods.length} semanas`}
            />
          </KpiGrid>

          {/* Tabela Semana a Semana */}
          <DataTableShell
            title="Distribuição quantílica por semana (P10, P50, P90)"
            count={<Badge variant="zinc" size="xs">{forecastResult.periods.length} semanas</Badge>}
          >
            <div className="overflow-x-auto">
              <Table className="w-full text-left text-xs border-collapse">
                <TableHeader>
                  <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <TableHead className="py-2.5 px-4">Semana</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">P10 (Conservador)</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">P50 (Ponto central)</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">P90 (Otimista)</TableHead>
                    <TableHead className="py-2.5 px-4">Banda de incerteza</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 font-mono tabular-nums">
                  {forecastResult.periods.map((period, idx) => {
                    const p50 = forecastResult.point_forecast[idx] || 0;
                    const p10 = forecastResult.quantiles?.['0.1']?.[idx] ?? Math.max(0, p50 * 0.7);
                    const p90 = forecastResult.quantiles?.['0.9']?.[idx] ?? (p50 * 1.3);
                    const spread = p90 - p10;

                    return (
                      <TableRow key={period} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                        <TableCell className="py-2.5 px-4 font-sans font-medium text-zinc-950 dark:text-zinc-50">
                          Semana {idx + 1} <span className="font-mono text-zinc-500 dark:text-zinc-400">({period})</span>
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right text-zinc-500 dark:text-zinc-400">
                          {p10.toFixed(1)} un
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-semibold text-zinc-950 dark:text-zinc-50">
                          {p50.toFixed(1)} un
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right text-zinc-500 dark:text-zinc-400">
                          {p90.toFixed(1)} un
                        </TableCell>
                        <TableCell className="py-2.5 px-4">
                          <div className="flex items-center gap-2 max-w-xs">
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 w-12 text-right">
                              ±{(spread / 2).toFixed(1)}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full bg-indigo-500/80 rounded-full"
                                style={{ width: `${Math.min(100, Math.max(15, (p50 / 50) * 100))}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </DataTableShell>
        </div>
      )}
    </div>
  );
}
