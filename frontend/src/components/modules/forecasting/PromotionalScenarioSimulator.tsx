'use client';

import React, { useState } from 'react';
import {
  Tag,
  Sparkles,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  PromotionalScenarioRequest,
  PromotionalScenarioResponse,
  simulatePromoScenario,
} from '@/api/forecasting';
import { cn } from '@/lib/utils';

const POPULAR_SKUS = ['5000', '5001', '5002', '5003', '5010', '5011', '5014', '5016'];

export function PromotionalScenarioSimulator() {
  const [sku, setSku] = useState('5000');
  const [promoName, setPromoName] = useState('Black Friday / Queima Sazonal');
  const [periodStart, setPeriodStart] = useState(2);
  const [durationPeriods, setDurationPeriods] = useState(2);
  const [expectedLift, setExpectedLift] = useState(2.0);
  const [discountPct, setDiscountPct] = useState(15);
  const [currentStock, setCurrentStock] = useState(97);
  const [costPrice, setCostPrice] = useState(150);
  const [sellingPrice, setSellingPrice] = useState(380);
  const [isSimulating, setIsSimulating] = useState(false);
  const [result, setResult] = useState<PromotionalScenarioResponse | null>(null);

  const fmtBrl = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  const handleSimulate = async (selectedSku?: string) => {
    const targetSku = selectedSku || sku;
    if (!targetSku) return;

    setIsSimulating(true);
    try {
      const today = new Date();
      const oneYearAgo = new Date();
      oneYearAgo.setDate(today.getDate() - 365);

      const payload: PromotionalScenarioRequest = {
        sku: targetSku,
        company_id: 1,
        start_date: oneYearAgo.toISOString().split('T')[0],
        end_date: today.toISOString().split('T')[0],
        horizon: 12,
        promotions: [
          {
            name: promoName,
            period_start: periodStart,
            duration_periods: durationPeriods,
            expected_lift: expectedLift,
            discount_percentage: discountPct / 100.0,
          },
        ],
        current_stock: currentStock,
        lead_time_weeks: 12,
        service_level: 0.95,
        cost_price: costPrice,
        selling_price: sellingPrice,
        cbm_per_unit: 0.085,
        weight_kg_per_unit: 5.2,
      };

      const res = await simulatePromoScenario(payload);
      setResult(res);
      toast.success('Cenário promocional simulado com sucesso!');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao simular cenário promocional.');
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Formulário de Parâmetros Promocionais ── */}
      <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Simulador What-If: Campanhas, Descontos & Margem
            </h3>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            Gate 6: Avaliação Causal de Margem Líquida e Risco de Ruptura
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          {/* SKU */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              SKU do Produto
            </label>
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value.trim())}
              placeholder="Ex: 5000"
              className="h-8.5 text-xs font-mono font-bold"
            />
          </div>

          {/* Nome da Campanha */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Nome da Campanha
            </label>
            <Input
              value={promoName}
              onChange={(e) => setPromoName(e.target.value)}
              placeholder="Ex: Black Friday"
              className="h-8.5 text-xs"
            />
          </div>

          {/* Início (Semana) & Duração */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Início (Semana) / Duração
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={0}
                max={10}
                value={periodStart}
                onChange={(e) => setPeriodStart(parseInt(e.target.value) || 0)}
                className="h-8.5 text-xs font-mono"
                title="Semana de início (0 a 11)"
              />
              <span className="text-muted-foreground text-xs">a</span>
              <Input
                type="number"
                min={1}
                max={6}
                value={durationPeriods}
                onChange={(e) => setDurationPeriods(parseInt(e.target.value) || 1)}
                className="h-8.5 text-xs font-mono"
                title="Duração em semanas"
              />
              <span className="text-muted-foreground text-xs">sem</span>
            </div>
          </div>

          {/* Uplift Esperado & Desconto % */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Uplift (Fator) / Desconto %
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                step="0.1"
                min={1.0}
                max={5.0}
                value={expectedLift}
                onChange={(e) => setExpectedLift(parseFloat(e.target.value) || 1.0)}
                className="h-8.5 text-xs font-mono"
                title="Multiplicador de volume (ex: 2.0x)"
              />
              <span className="text-muted-foreground text-xs">x</span>
              <Input
                type="number"
                min={0}
                max={60}
                value={discountPct}
                onChange={(e) => setDiscountPct(parseFloat(e.target.value) || 0)}
                className="h-8.5 text-xs font-mono"
                title="Desconto concedido em %"
              />
              <span className="text-muted-foreground text-xs">%</span>
            </div>
          </div>

          {/* Estoque Atual */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Estoque Físico Disponível
            </label>
            <Input
              type="number"
              value={currentStock}
              onChange={(e) => setCurrentStock(parseFloat(e.target.value) || 0)}
              className="h-8.5 text-xs font-mono"
            />
          </div>

          {/* Preço de Custo */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Custo Unitário (R$)
            </label>
            <Input
              type="number"
              value={costPrice}
              onChange={(e) => setCostPrice(parseFloat(e.target.value) || 0)}
              className="h-8.5 text-xs font-mono"
            />
          </div>

          {/* Preço de Venda Base */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Preço de Venda Base (R$)
            </label>
            <Input
              type="number"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
              className="h-8.5 text-xs font-mono"
            />
          </div>

          {/* Disparo */}
          <div className="flex items-end">
            <Button
              size="sm"
              disabled={isSimulating || !sku}
              onClick={() => handleSimulate()}
              className="w-full h-8.5 text-xs font-bold gap-1.5 cursor-pointer bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{isSimulating ? 'Simulando...' : 'Simular Campanha'}</span>
            </Button>
          </div>
        </div>

        {/* Quick SKU pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[10px] text-muted-foreground font-medium mr-1">SKUs Piloto:</span>
          {POPULAR_SKUS.map((sampleSku) => (
            <button
              key={sampleSku}
              type="button"
              onClick={() => {
                setSku(sampleSku);
                handleSimulate(sampleSku);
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

      {/* ── Resultado da Simulação What-If ── */}
      {result && (
        <div className="space-y-4">
          {/* Card de Alerta de Ruptura */}
          {result.stockout_risk_flag ? (
            <div className="flex items-start gap-3 p-4 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-900 dark:text-rose-200">
              <AlertCircle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
              <div className="text-xs space-y-1">
                <span className="font-bold text-sm">
                  Alerta Crítico: Risco de Ruptura na Semana {(result.stockout_week_index ?? 0) + 1}!
                </span>
                <p className="text-rose-800/90 dark:text-rose-300/90 leading-relaxed">
                  A aceleração promocional de <strong>{result.incremental_demand_units} unidades adicionais</strong> esgotará o estoque físico antes do término da campanha. Para viabilizar este evento sem romper o canal, é necessária reposição antecipada de <strong>{result.incremental_order_units} unidades</strong> (+{result.incremental_cbm} m³ de contêiner).
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Estoque Suficiente:</strong> O volume atual de {currentStock} unidades absorve a campanha de {result.promo_total_demand.toFixed(0)} un sem risco de ruptura no horizonte.
              </span>
            </div>
          )}

          {/* Grid de Impacto Financeiro & Margem */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Demanda Incremental
              </span>
              <div className="text-sm font-bold font-mono text-primary mt-1">
                +{result.incremental_demand_units} un ({result.demand_increase_pct > 0 ? `+${result.demand_increase_pct}%` : '0%'})
              </div>
              <span className="text-[10px] text-muted-foreground">
                Base: {result.base_total_demand} un ➔ Promo: {result.promo_total_demand} un
              </span>
            </div>

            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Receita Projetada
              </span>
              <div className="text-sm font-bold font-mono text-foreground mt-1">
                {fmtBrl(result.estimated_revenue_promo)}
              </div>
              <span className="text-[10px] text-muted-foreground">
                Base sem promo: {fmtBrl(result.estimated_revenue_base)}
              </span>
            </div>

            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Impacto na Margem Líquida
              </span>
              <div
                className={cn(
                  'text-sm font-extrabold font-mono mt-1',
                  result.margin_impact >= 0 ? 'text-emerald-600' : 'text-rose-600'
                )}
              >
                {result.margin_impact >= 0 ? `+${fmtBrl(result.margin_impact)}` : fmtBrl(result.margin_impact)}
              </div>
              <span className="text-[10px] text-muted-foreground">
                {result.margin_impact >= 0 ? '✓ Campanha lucrativa' : '⚠ Queima destrutiva de margem'}
              </span>
            </div>

            <div className="bg-card p-3 rounded-lg border border-border shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Reposição Extra / CBM
              </span>
              <div className="text-sm font-bold font-mono text-foreground mt-1">
                +{result.incremental_order_units} un
              </div>
              <span className="text-[10px] text-muted-foreground font-mono">
                +{result.incremental_cbm} m³ · {fmtBrl(result.incremental_order_value)}
              </span>
            </div>
          </div>

          {/* Linha do Tempo Semana a Semana */}
          <div className="bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="p-3 bg-muted/20 border-b border-border flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                Cronograma de Demanda, Preço e Saldo de Estoque
              </span>
              <span className="text-xs text-muted-foreground font-mono">
                {result.timeline.length} semanas avaliadas
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/10 font-semibold text-muted-foreground">
                    <th className="py-2.5 px-3">Semana</th>
                    <th className="py-2.5 px-3 text-right">Demanda Base</th>
                    <th className="py-2.5 px-3 text-right">Demanda Promo</th>
                    <th className="py-2.5 px-3 text-right">Lift</th>
                    <th className="py-2.5 px-3 text-right">Preço Efetivo</th>
                    <th className="py-2.5 px-3 text-right">Estoque Projetado</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 font-mono">
                  {result.timeline.map((item) => {
                    const discount = item.has_active_promotion ? discountPct / 100 : 0;
                    const effectivePrice = sellingPrice * (1 - discount);

                    return (
                      <tr
                        key={item.period_index}
                        className={cn(
                          'hover:bg-muted/10 transition-colors',
                          item.has_active_promotion && 'bg-primary/[0.03]',
                          item.is_stockout && 'bg-rose-500/[0.04]'
                        )}
                      >
                        <td className="py-2.5 px-3 font-semibold text-foreground">
                          Semana {item.period_index + 1}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {item.base_demand.toFixed(1)} un
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-foreground">
                          {item.promo_demand.toFixed(1)} un
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded text-[10px] font-bold',
                              item.has_active_promotion
                                ? 'bg-primary/15 text-primary'
                                : 'text-muted-foreground'
                            )}
                          >
                            {item.lift_factor.toFixed(1)}x
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {fmtBrl(effectivePrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">
                          <span
                            className={cn(
                              item.projected_ending_stock <= 0
                                ? 'text-rose-600 font-extrabold'
                                : 'text-foreground'
                            )}
                          >
                            {item.projected_ending_stock.toFixed(0)} un
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {item.is_stockout ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/20 text-rose-700 dark:text-rose-400">
                              RUPTURA
                            </span>
                          ) : item.has_active_promotion ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                              PROMO ATIVA
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">Regular</span>
                          )}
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
