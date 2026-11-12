'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from 'react';
import {
  Tag,
  Play,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { BareButton, Button } from "@/components/ui/button";
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { KpiCard, KpiGrid, DataTableShell } from '@/components/layout/page';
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
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Simulador What-If: Campanhas, descontos e margem
            </h3>
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            Gate 6: avaliação causal de margem líquida e risco de ruptura
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* SKU */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              SKU do produto
            </label>
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value.trim())}
              placeholder="Ex: 5000"
              className="h-9 text-xs font-mono font-semibold"
            />
          </div>

          {/* Nome da Campanha */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Nome da campanha
            </label>
            <Input
              value={promoName}
              onChange={(e) => setPromoName(e.target.value)}
              placeholder="Ex: Black Friday"
              className="h-9 text-xs"
            />
          </div>

          {/* Início (Semana) & Duração */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Início (semana) e duração
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={0}
                max={10}
                value={periodStart}
                onChange={(e) => setPeriodStart(parseInt(e.target.value) || 0)}
                className="h-9 text-xs font-mono tabular-nums"
                title="Semana de início (0 a 11)"
              />
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">a</span>
              <Input
                type="number"
                min={1}
                max={6}
                value={durationPeriods}
                onChange={(e) => setDurationPeriods(parseInt(e.target.value) || 1)}
                className="h-9 text-xs font-mono tabular-nums"
                title="Duração em semanas"
              />
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">sem</span>
            </div>
          </div>

          {/* Uplift Esperado & Desconto % */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Uplift (fator) / Desconto %
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                step="0.1"
                min={1.0}
                max={5.0}
                value={expectedLift}
                onChange={(e) => setExpectedLift(parseFloat(e.target.value) || 1.0)}
                className="h-9 text-xs font-mono tabular-nums"
                title="Multiplicador de volume (ex: 2.0x)"
              />
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">x</span>
              <Input
                type="number"
                min={0}
                max={60}
                value={discountPct}
                onChange={(e) => setDiscountPct(parseFloat(e.target.value) || 0)}
                className="h-9 text-xs font-mono tabular-nums"
                title="Desconto concedido em %"
              />
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">%</span>
            </div>
          </div>

          {/* Estoque Atual */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Estoque físico disponível
            </label>
            <Input
              type="number"
              value={currentStock}
              onChange={(e) => setCurrentStock(parseFloat(e.target.value) || 0)}
              className="h-9 text-xs font-mono tabular-nums"
            />
          </div>

          {/* Preço de Custo */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Custo unitário (R$)
            </label>
            <Input
              type="number"
              value={costPrice}
              onChange={(e) => setCostPrice(parseFloat(e.target.value) || 0)}
              className="h-9 text-xs font-mono tabular-nums"
            />
          </div>

          {/* Preço de Venda Base */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Preço de venda base (R$)
            </label>
            <Input
              type="number"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
              className="h-9 text-xs font-mono tabular-nums"
            />
          </div>

          {/* Disparo */}
          <div className="flex items-end">
            <Button
              size="sm"
              disabled={isSimulating || !sku}
              onClick={() => handleSimulate()}
              className="w-full h-9"
            >
              {isSimulating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>{isSimulating ? 'Simulando...' : 'Simular Campanha'}</span>
            </Button>
          </div>
        </div>

        {/* Quick SKU pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mr-1">SKUs piloto:</span>
          {POPULAR_SKUS.map((sampleSku) => (
            <BareButton
              key={sampleSku}
              type="button"
              onClick={() => {
                setSku(sampleSku);
                handleSimulate(sampleSku);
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

      {/* ── Resultado da Simulação What-If ── */}
      {result && (
        <div className="space-y-5">
          {/* Card de Alerta de Ruptura */}
          {result.stockout_risk_flag ? (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-900 dark:text-rose-200">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
              <div className="text-xs space-y-1">
                <span className="font-semibold text-sm block">
                  Alerta crítico: risco de ruptura na semana {(result.stockout_week_index ?? 0) + 1}
                </span>
                <p className="text-rose-800/90 dark:text-rose-300/90 leading-relaxed">
                  A aceleração promocional de <strong>{result.incremental_demand_units} unidades adicionais</strong> esgotará o estoque físico antes do término da campanha. Para viabilizar este evento sem romper o canal, é necessária reposição antecipada de <strong>{result.incremental_order_units} unidades</strong> (+{result.incremental_cbm} m³ de contêiner).
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-900 dark:text-emerald-200 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                <strong>Estoque suficiente:</strong> O volume atual de {currentStock} unidades absorve a campanha de {result.promo_total_demand.toFixed(0)} un sem risco de ruptura no horizonte.
              </span>
            </div>
          )}

          {/* Grid de Impacto Financeiro & Margem */}
          <KpiGrid className="mb-0" cols={4}>
            <KpiCard
              title="Demanda incremental"
              value={`+${result.incremental_demand_units} un`}
              animateValue={false}
              badge={
                <Badge variant="indigo" size="xs">
                  {result.demand_increase_pct > 0 ? `+${result.demand_increase_pct}%` : '0%'}
                </Badge>
              }
              subtitle={
                <span className="inline-flex items-center gap-1">
                  <span>Base: {result.base_total_demand} un</span>
                  <ArrowRight className="w-3 h-3" />
                  <span>Promo: {result.promo_total_demand} un</span>
                </span>
              }
            />

            <KpiCard
              title="Receita projetada"
              value={fmtBrl(result.estimated_revenue_promo)}
              subtitle={`Base sem promo: ${fmtBrl(result.estimated_revenue_base)}`}
            />

            <KpiCard
              title="Impacto na margem líquida"
              value={result.margin_impact >= 0 ? `+${fmtBrl(result.margin_impact)}` : fmtBrl(result.margin_impact)}
              subtitle={
                <span
                  className={cn(
                    'inline-flex items-center gap-1 font-medium',
                    result.margin_impact >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {result.margin_impact >= 0 ? (
                    <>
                      <TrendingUp className="w-3 h-3" />
                      <span>Campanha lucrativa</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3 h-3" />
                      <span>Queima destrutiva de margem</span>
                    </>
                  )}
                </span>
              }
            />

            <KpiCard
              title="Reposição extra / CBM"
              value={`+${result.incremental_order_units} un`}
              subtitle={`+${result.incremental_cbm} m³ · ${fmtBrl(result.incremental_order_value)}`}
            />
          </KpiGrid>

          {/* Linha do Tempo Semana a Semana */}
          <DataTableShell
            title="Cronograma de demanda, preço e saldo de estoque"
            count={<Badge variant="zinc" size="xs">{result.timeline.length} semanas</Badge>}
          >
            <div className="overflow-x-auto">
              <Table className="w-full text-left text-xs border-collapse">
                <TableHeader>
                  <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <TableHead className="py-2.5 px-4">Semana</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">Demanda base</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">Demanda promo</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">Lift</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">Preço efetivo</TableHead>
                    <TableHead className="py-2.5 px-3 text-right">Estoque projetado</TableHead>
                    <TableHead className="py-2.5 px-4 text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 font-mono tabular-nums">
                  {result.timeline.map((item) => {
                    const discount = item.has_active_promotion ? discountPct / 100 : 0;
                    const effectivePrice = sellingPrice * (1 - discount);

                    return (
                      <TableRow
                        key={item.period_index}
                        className={cn(
                          'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors',
                          item.has_active_promotion && 'bg-indigo-500/[0.02]',
                          item.is_stockout && 'bg-rose-500/[0.03]'
                        )}
                      >
                        <TableCell className="py-2.5 px-4 font-sans font-medium text-zinc-950 dark:text-zinc-50">
                          Semana {item.period_index + 1}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right text-zinc-500 dark:text-zinc-400">
                          {item.base_demand.toFixed(1)} un
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-semibold text-zinc-950 dark:text-zinc-50">
                          {item.promo_demand.toFixed(1)} un
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right">
                          <Badge variant={item.has_active_promotion ? 'indigo' : 'zinc'} size="xs">
                            {item.lift_factor.toFixed(1)}x
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right text-zinc-600 dark:text-zinc-400">
                          {fmtBrl(effectivePrice)}
                        </TableCell>
                        <TableCell className="py-2.5 px-3 text-right font-semibold">
                          <span
                            className={cn(
                              item.projected_ending_stock <= 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-zinc-950 dark:text-zinc-50'
                            )}
                          >
                            {item.projected_ending_stock.toFixed(0)} un
                          </span>
                        </TableCell>
                        <TableCell className="py-2.5 px-4 text-center">
                          {item.is_stockout ? (
                            <Badge variant="rose" size="xs" dot>
                              Ruptura
                            </Badge>
                          ) : item.has_active_promotion ? (
                            <Badge variant="amber" size="xs" dot>
                              Promo ativa
                            </Badge>
                          ) : (
                            <Badge variant="zinc" size="xs">
                              Regular
                            </Badge>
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
      )}
    </div>
  );
}
