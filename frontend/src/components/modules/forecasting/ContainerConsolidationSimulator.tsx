'use client';

import React, { useState } from 'react';
import {
  Container,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  SupplierOrderConsolidationRequest,
  SupplierOrderConsolidationResponse,
  RecommendationRequestItem,
  consolidateSupplierOrders,
} from '@/api/forecasting';
import { cn } from '@/lib/utils';

const DEFAULT_DEMO_ITEMS: RecommendationRequestItem[] = [
  {
    sku: '5000',
    current_stock: 97,
    lead_time_periods: 4,
    review_period: 1,
    target_service_level: 0.9,
    min_order_quantity: 20,
    order_multiple: 10,
    unit_cost: 150.0,
    selling_price: 380.0,
    min_supplier_order_value: 50000.0,
    cbm_per_unit: 0.085,
    weight_kg_per_unit: 5.2,
    master_box_qty: 4,
    max_coverage_periods: 26,
  },
  {
    sku: '5010',
    current_stock: 44,
    lead_time_periods: 4,
    review_period: 1,
    target_service_level: 0.9,
    min_order_quantity: 50,
    order_multiple: 12,
    unit_cost: 65.0,
    selling_price: 179.0,
    min_supplier_order_value: 50000.0,
    cbm_per_unit: 0.025,
    weight_kg_per_unit: 1.8,
    master_box_qty: 12,
    max_coverage_periods: 26,
  },
  {
    sku: '5011',
    current_stock: 59,
    lead_time_periods: 4,
    review_period: 1,
    target_service_level: 0.9,
    min_order_quantity: 30,
    order_multiple: 12,
    unit_cost: 72.0,
    selling_price: 199.0,
    min_supplier_order_value: 50000.0,
    cbm_per_unit: 0.028,
    weight_kg_per_unit: 2.1,
    master_box_qty: 12,
    max_coverage_periods: 26,
  },
  {
    sku: '5014',
    current_stock: 45,
    lead_time_periods: 4,
    review_period: 1,
    target_service_level: 0.9,
    min_order_quantity: 25,
    order_multiple: 5,
    unit_cost: 130.0,
    selling_price: 340.0,
    min_supplier_order_value: 50000.0,
    cbm_per_unit: 0.062,
    weight_kg_per_unit: 4.5,
    master_box_qty: 4,
    max_coverage_periods: 26,
  },
];

export function ContainerConsolidationSimulator() {
  const [containerType, setContainerType] = useState<'40HC' | '20DRY'>('40HC');
  const [budgetCeiling, setBudgetCeiling] = useState<number>(60000);
  const [maxCoverageWeeks, setMaxCoverageWeeks] = useState<number>(26);
  const [items, setItems] = useState<RecommendationRequestItem[]>(DEFAULT_DEMO_ITEMS);
  const [isSimulating, setIsSimulating] = useState(false);
  const [result, setResult] = useState<SupplierOrderConsolidationResponse | null>(null);

  const containerCbmCap = containerType === '40HC' ? 68.0 : 33.0;
  const containerWeightCap = containerType === '40HC' ? 26000.0 : 21000.0;

  const fmtBrl = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  const handleUpdateItem = (
    index: number,
    field: keyof RecommendationRequestItem,
    value: number | string | undefined
  ) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleSimulate = async () => {
    setIsSimulating(true);
    try {
      const payload: SupplierOrderConsolidationRequest = {
        supplier_id: 'SUP-RUNCHEN-01',
        supplier_name: 'Runchen Electric Appliance Co.',
        container_type: containerType,
        container_cbm_capacity: containerCbmCap,
        container_weight_capacity_kg: containerWeightCap,
        budget_ceiling: budgetCeiling > 0 ? budgetCeiling : null,
        max_coverage_periods: maxCoverageWeeks > 0 ? maxCoverageWeeks : null,
        items: items.map((item) => ({
          ...item,
          max_coverage_periods: maxCoverageWeeks,
        })),
      };

      const response = await consolidateSupplierOrders(payload);
      setResult(response);
      toast.success('Consolidação calculada com sucesso!');
    } catch (error) {
      console.error(error);
      toast.error('Erro ao calcular consolidação de contêiner.');
    } finally {
      setIsSimulating(false);
    }
  };

  const cbmPercent = result ? Math.min(100, Math.round((result.total_cbm / containerCbmCap) * 100)) : 0;
  const weightPercent = result ? Math.min(100, Math.round((result.total_weight_kg / containerWeightCap) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* ── Premissas de Consolidação & Trava Financeira (Gate 5) ── */}
      <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <Container className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Parâmetros de Consolidação Marítima & Gate 5
            </h3>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            Smart Top-Up com Caixa Master & Teto Orçamentário
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          {/* Tipo de Contêiner */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Tipo de Equipamento
            </label>
            <div className="flex items-center p-0.5 rounded-lg border border-border bg-muted/20">
              <button
                type="button"
                onClick={() => setContainerType('40HC')}
                className={cn(
                  'flex-1 py-1 px-2 text-[11px] font-medium rounded cursor-pointer transition-all',
                  containerType === '40HC' ? 'bg-card text-foreground font-bold shadow-2xs' : 'text-muted-foreground'
                )}
              >
                40&apos; High Cube (68 m³)
              </button>
              <button
                type="button"
                onClick={() => setContainerType('20DRY')}
                className={cn(
                  'flex-1 py-1 px-2 text-[11px] font-medium rounded cursor-pointer transition-all',
                  containerType === '20DRY' ? 'bg-card text-foreground font-bold shadow-2xs' : 'text-muted-foreground'
                )}
              >
                20&apos; Dry (33 m³)
              </button>
            </div>
          </div>

          {/* Teto Orçamentário */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Teto de Orçamento (Budget Ceiling)
            </label>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground font-mono text-xs">
                R$
              </span>
              <Input
                type="number"
                value={budgetCeiling}
                onChange={(e) => setBudgetCeiling(parseFloat(e.target.value) || 0)}
                className="h-8.5 pl-8 text-xs font-mono"
              />
            </div>
          </div>

          {/* Cobertura Máxima (Antiecesso) */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Trava Antiecesso (Cobertura Máx.)
            </label>
            <div className="relative">
              <Input
                type="number"
                value={maxCoverageWeeks}
                onChange={(e) => setMaxCoverageWeeks(parseInt(e.target.value) || 0)}
                className="h-8.5 pr-14 text-xs font-mono"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                semanas
              </span>
            </div>
          </div>

          {/* Botão de Disparo */}
          <div className="flex items-end">
            <Button
              size="sm"
              disabled={isSimulating}
              onClick={handleSimulate}
              className="w-full h-8.5 text-xs font-bold gap-1.5 cursor-pointer bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{isSimulating ? 'Calculando...' : 'Calcular Smart Top-Up'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ── Visualização da Ocupação do Contêiner ── */}
      {result && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card Ocupação Volumétrica */}
          <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Ocupação CBM
              </span>
              <span className="text-xs font-mono font-bold text-foreground">
                {result.total_cbm.toFixed(1)} / {containerCbmCap} m³
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-muted/40 overflow-hidden">
              <div
                className={cn(
                  'h-full transition-all duration-500 rounded-full',
                  cbmPercent >= 90 ? 'bg-emerald-500' : cbmPercent >= 70 ? 'bg-blue-500' : 'bg-amber-500'
                )}
                style={{ width: `${cbmPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
              <span>{cbmPercent}% preenchido</span>
              <span>{result.containers_required} contêiner(es)</span>
            </div>
          </div>

          {/* Card Peso Total */}
          <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Capacidade de Peso
              </span>
              <span className="text-xs font-mono font-bold text-foreground">
                {(result.total_weight_kg / 1000).toFixed(1)} / {(containerWeightCap / 1000).toFixed(0)} ton
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-muted/40 overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-500 rounded-full"
                style={{ width: `${weightPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
              <span>{weightPercent}% da carga máxima</span>
              <span>Margem segura de peso</span>
            </div>
          </div>

          {/* Card Financeiro & Teto Orçamentário */}
          <div className="bg-card p-4 rounded-lg border border-border shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Total do Pedido
              </span>
              {result.budget_exceeded && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-700 dark:text-rose-400">
                  TETO EXCEDIDO
                </span>
              )}
            </div>
            <div className="text-xl font-extrabold font-display tabular-nums text-foreground">
              {fmtBrl(result.total_value)}
            </div>
            <div className="text-[11px] text-muted-foreground flex items-center justify-between font-mono">
              <span>Teto: {budgetCeiling > 0 ? fmtBrl(budgetCeiling) : 'Sem teto'}</span>
              <span className={cn(result.meets_minimum_value ? 'text-emerald-600 font-bold' : 'text-amber-600')}>
                {result.meets_minimum_value ? '✓ Atinge MOV' : 'Abaixo do MOV'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Sugestões de Smart Top-Up Geradas ── */}
      {result && result.top_up_suggestions.length > 0 && (
        <div className="bg-emerald-500/[0.03] border border-emerald-500/20 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
              Sugestões de Smart Top-Up (Caixa Master & Teto Orçamentário Respeitados)
            </h4>
          </div>

          <div className="divide-y divide-emerald-500/10 text-xs">
            {result.top_up_suggestions.map((sug, idx) => (
              <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-foreground">SKU {sug.sku}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold text-[11px]">
                      +{sug.units_added} un
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{sug.reason}</p>
                </div>
                <div className="flex items-center gap-4 text-right font-mono text-[11px]">
                  <div>
                    <span className="text-muted-foreground block text-[10px]">CBM Adicional</span>
                    <span className="font-semibold text-foreground">+{sug.additional_cbm.toFixed(2)} m³</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">Valor Adicional</span>
                    <span className="font-semibold text-foreground">+{fmtBrl(sug.additional_value)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Tabela de SKUs do Fornecedor ── */}
      <div className="bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
        <div className="p-3 bg-muted/20 border-b border-border flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
            SKUs em Avaliação para Reposição
          </span>
          <span className="text-xs text-muted-foreground font-mono">
            {items.length} SKUs configurados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/10 font-semibold text-muted-foreground">
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3 text-right">Estoque Atual</th>
                <th className="py-2.5 px-3 text-right">Custo Unit (R$)</th>
                <th className="py-2.5 px-3 text-right">Volume (CBM)</th>
                <th className="py-2.5 px-3 text-right">Caixa Master (un)</th>
                <th className="py-2.5 px-3 text-right">Múltiplo Pedido</th>
                <th className="py-2.5 px-3 text-right">MOQ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {items.map((item, index) => (
                <tr key={item.sku} className="hover:bg-muted/10 transition-colors">
                  <td className="py-2.5 px-3 font-mono font-bold text-foreground">
                    {item.sku}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.current_stock}
                      onChange={(e) => handleUpdateItem(index, 'current_stock', parseFloat(e.target.value) || 0)}
                      className="h-7 w-20 text-right font-mono text-xs ml-auto"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.unit_cost}
                      onChange={(e) => handleUpdateItem(index, 'unit_cost', parseFloat(e.target.value) || 0)}
                      className="h-7 w-24 text-right font-mono text-xs ml-auto"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      step="0.001"
                      value={item.cbm_per_unit}
                      onChange={(e) => handleUpdateItem(index, 'cbm_per_unit', parseFloat(e.target.value) || 0)}
                      className="h-7 w-20 text-right font-mono text-xs ml-auto"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.master_box_qty || 1}
                      onChange={(e) => handleUpdateItem(index, 'master_box_qty', parseInt(e.target.value) || 1)}
                      className="h-7 w-20 text-right font-mono text-xs font-bold text-primary ml-auto"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.order_multiple}
                      onChange={(e) => handleUpdateItem(index, 'order_multiple', parseInt(e.target.value) || 1)}
                      className="h-7 w-20 text-right font-mono text-xs ml-auto"
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.min_order_quantity}
                      onChange={(e) => handleUpdateItem(index, 'min_order_quantity', parseInt(e.target.value) || 1)}
                      className="h-7 w-20 text-right font-mono text-xs ml-auto"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
