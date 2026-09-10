'use client';

import React, { useState } from 'react';
import {
  TrendingUp,
  Search,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
      <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Projeção Consultiva de Demanda por SKU
            </h3>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            Quantis P10 / P50 / P90 com Desrepressão de Vendas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          {/* SKU Input */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Código do SKU
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={sku}
                onChange={(e) => setSku(e.target.value.trim())}
                placeholder="Ex: 5000"
                className="h-8.5 pl-8 text-xs font-mono font-bold"
              />
            </div>
          </div>

          {/* Provedor / Modelo */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Modelo Estatístico
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full h-8.5 px-2 text-xs rounded-md border border-border bg-card text-foreground cursor-pointer"
            >
              <option value="ridge_arx">Ridge ARX (Recomendado / Piloto Novoon)</option>
              <option value="adaptive_mean_reversion">Adaptive Mean Reversion</option>
              <option value="moving_average">Moving Average (Média Móvel)</option>
              <option value="ets">ETS (Holt-Winters Exponencial)</option>
              <option value="croston_sba">Croston SBA (Demanda Intermitente)</option>
              <option value="seasonal_naive">Seasonal Naive</option>
            </select>
          </div>

          {/* Horizonte em Semanas */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Horizonte de Projeção
            </label>
            <div className="relative">
              <Input
                type="number"
                value={horizon}
                min={1}
                max={52}
                onChange={(e) => setHorizon(parseInt(e.target.value) || 12)}
                className="h-8.5 pr-14 text-xs font-mono"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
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
              className="w-full h-8.5 text-xs font-bold gap-1.5 cursor-pointer bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{isLoading ? 'Calculando...' : 'Gerar Projeção'}</span>
            </Button>
          </div>
        </div>

        {/* Quick SKU selector badges */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[10px] text-muted-foreground font-medium mr-1">SKUs Piloto:</span>
          {POPULAR_SKUS.map((sampleSku) => (
            <button
              key={sampleSku}
              type="button"
              onClick={() => {
                setSku(sampleSku);
                handleRunForecast(sampleSku);
              }}
              className={cn(
                'px-2 py-0.5 rounded text-[10px] font-mono transition-all cursor-pointer border',
                sku === sampleSku
                  ? 'bg-primary/15 text-primary border-primary/30 font-bold'
                  : 'bg-muted/30 text-muted-foreground border-border hover:text-foreground'
              )}
            >
              {sampleSku}
            </button>
          ))}
        </div>
      </div>

      {/* ── Resultado da Projeção ── */}
      {forecastResult && (
        <div className="space-y-4">
          {/* Métricas de Validação / Acurácia */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Modelo Selecionado
              </span>
              <div className="text-sm font-bold font-mono text-primary mt-1">
                {forecastResult.provider}
              </div>
              <span className="text-[10px] text-muted-foreground">Frequência Semanal</span>
            </div>

            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                WAPE (Backtest)
              </span>
              <div className="text-sm font-bold font-mono text-foreground mt-1">
                {forecastResult.wape != null ? `${(forecastResult.wape * 100).toFixed(1)}%` : 'N/A'}
              </div>
              <span className="text-[10px] text-muted-foreground">Erro Percentual Ponderado</span>
            </div>

            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                MASE
              </span>
              <div className="text-sm font-bold font-mono text-foreground mt-1">
                {forecastResult.mase != null ? forecastResult.mase.toFixed(2) : 'N/A'}
              </div>
              <span className="text-[10px] text-muted-foreground">Escala relativa ao baseline</span>
            </div>

            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Demanda Total Projetada
              </span>
              <div className="text-sm font-bold font-mono text-emerald-600 mt-1">
                {Math.round(forecastResult.point_forecast.reduce((a, b) => a + b, 0)).toLocaleString('pt-BR')} un
              </div>
              <span className="text-[10px] text-muted-foreground">Próximas {forecastResult.periods.length} semanas</span>
            </div>
          </div>

          {/* Tabela Semana a Semana */}
          <div className="bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="p-3 bg-muted/20 border-b border-border flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                Distribuição Quantílica por Semana (P10, P50, P90)
              </span>
              <span className="text-xs text-muted-foreground font-mono">
                {forecastResult.periods.length} semanas projetadas
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/10 font-semibold text-muted-foreground">
                    <th className="py-2.5 px-3">Semana</th>
                    <th className="py-2.5 px-3 text-right">P10 (Conservador)</th>
                    <th className="py-2.5 px-3 text-right">P50 (Ponto Central)</th>
                    <th className="py-2.5 px-3 text-right">P90 (Otimista)</th>
                    <th className="py-2.5 px-3">Banda de Incerteza</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 font-mono">
                  {forecastResult.periods.map((period, idx) => {
                    const p50 = forecastResult.point_forecast[idx] || 0;
                    const p10 = forecastResult.quantiles?.['0.1']?.[idx] ?? Math.max(0, p50 * 0.7);
                    const p90 = forecastResult.quantiles?.['0.9']?.[idx] ?? (p50 * 1.3);
                    const spread = p90 - p10;

                    return (
                      <tr key={period} className="hover:bg-muted/10 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-foreground">
                          Semana {idx + 1} ({period})
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {p10.toFixed(1)} un
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-foreground">
                          {p50.toFixed(1)} un
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {p90.toFixed(1)} un
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2 max-w-xs">
                            <span className="text-[10px] text-muted-foreground w-12 text-right">±{(spread / 2).toFixed(1)}</span>
                            <div className="flex-1 h-2 rounded-full bg-muted/40 overflow-hidden">
                              <div
                                className="h-full bg-primary/70 rounded-full"
                                style={{ width: `${Math.min(100, Math.max(15, (p50 / 50) * 100))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
