'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from 'react';
import {
  Container,
  Calculator,
  CheckCircle2,
  Check,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { DataTableShell } from '@/components/layout/page';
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
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Container className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Parâmetros de consolidação marítima e Gate 5
            </h3>
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            Smart Top-Up com caixa master e teto orçamentário
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Tipo de Contêiner */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Tipo de equipamento
            </label>
            <SegmentedControl
              size="sm"
              fullWidth
              layoutId="container-type-selector"
              value={containerType}
              onChange={(val) => setContainerType(val as '40HC' | '20DRY')}
              items={[
                { id: '40HC', label: "40' HC (68 m³)" },
                { id: '20DRY', label: "20' Dry (33 m³)" },
              ]}
            />
          </div>

          {/* Teto Orçamentário */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Teto de orçamento
            </label>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 font-mono text-xs">
                R$
              </span>
              <Input
                type="number"
                value={budgetCeiling}
                onChange={(e) => setBudgetCeiling(parseFloat(e.target.value) || 0)}
                className="h-9 pl-8 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Cobertura Máxima (Antiecesso) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
              Trava antiexcesso (cobertura máx.)
            </label>
            <div className="relative">
              <Input
                type="number"
                value={maxCoverageWeeks}
                onChange={(e) => setMaxCoverageWeeks(parseInt(e.target.value) || 0)}
                className="h-9 pr-16 text-xs font-mono tabular-nums"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 text-xs">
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
              className="w-full h-9"
            >
              {isSimulating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Calculator className="w-3.5 h-3.5" />
              )}
              <span>{isSimulating ? 'Calculando...' : 'Calcular Smart Top-Up'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ── Visualização da Ocupação do Contêiner ── */}
      {result && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card Ocupação Volumétrica */}
          <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Ocupação CBM
              </span>
              <span className="text-xs font-mono font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {result.total_cbm.toFixed(1)} / {containerCbmCap} m³
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className={cn(
                  'h-full transition-all duration-500 rounded-full',
                  cbmPercent >= 90 ? 'bg-emerald-500' : cbmPercent >= 70 ? 'bg-indigo-500' : 'bg-amber-500'
                )}
                style={{ width: `${cbmPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              <span>{cbmPercent}% preenchido</span>
              <span>{result.containers_required} contêiner(es)</span>
            </div>
          </div>

          {/* Card Peso Total */}
          <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Capacidade de peso
              </span>
              <span className="text-xs font-mono font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {(result.total_weight_kg / 1000).toFixed(1)} / {(containerWeightCap / 1000).toFixed(0)} ton
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-500 rounded-full"
                style={{ width: `${weightPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              <span>{weightPercent}% da carga máxima</span>
              <span>Margem segura de peso</span>
            </div>
          </div>

          {/* Card Financeiro & Teto Orçamentário */}
          <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Total do pedido
              </span>
              {result.budget_exceeded && (
                <Badge variant="rose" size="xs" dot>
                  Teto excedido
                </Badge>
              )}
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums tracking-tight text-zinc-950 dark:text-zinc-50">
              {fmtBrl(result.total_value)}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between font-mono tabular-nums">
              <span>Teto: {budgetCeiling > 0 ? fmtBrl(budgetCeiling) : 'Sem teto'}</span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-medium',
                  result.meets_minimum_value
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                )}
              >
                {result.meets_minimum_value && <Check className="w-3 h-3" />}
                {result.meets_minimum_value ? 'Atinge MOV' : 'Abaixo do MOV'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Sugestões de Smart Top-Up Geradas ── */}
      {result && result.top_up_suggestions.length > 0 && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              Sugestões de Smart Top-Up (caixa master e teto orçamentário respeitados)
            </h4>
          </div>

          <div className="divide-y divide-emerald-500/15 text-xs">
            {result.top_up_suggestions.map((sug, idx) => (
              <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50">
                      SKU {sug.sku}
                    </span>
                    <Badge variant="emerald" size="xs">
                      +{sug.units_added} un
                    </Badge>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400">{sug.reason}</p>
                </div>
                <div className="flex items-center gap-4 text-right font-mono tabular-nums text-[11px]">
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">CBM adicional</span>
                    <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                      +{sug.additional_cbm.toFixed(2)} m³
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block text-[10px]">Valor adicional</span>
                    <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                      +{fmtBrl(sug.additional_value)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Tabela de SKUs do Fornecedor ── */}
      <DataTableShell
        title="SKUs em avaliação para reposição"
        subtitle="Ajuste quantidades, custo unitário e múltiplos de caixa master antes de consolidar."
        count={<Badge variant="zinc" size="xs">{items.length} SKUs</Badge>}
      >
        <div className="overflow-x-auto">
          <Table className="w-full text-left text-xs border-collapse">
            <TableHeader>
              <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <TableHead className="py-2.5 px-4">SKU</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Estoque atual</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Custo unit. (R$)</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Volume (CBM)</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Caixa master (un)</TableHead>
                <TableHead className="py-2.5 px-3 text-right">Múltiplo pedido</TableHead>
                <TableHead className="py-2.5 px-4 text-right">MOQ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {items.map((item, index) => (
                <TableRow key={item.sku} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                  <TableCell className="py-2.5 px-4 font-mono font-semibold text-zinc-950 dark:text-zinc-50">
                    {item.sku}
                  </TableCell>
                  <TableCell className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.current_stock}
                      onChange={(e) => handleUpdateItem(index, 'current_stock', parseFloat(e.target.value) || 0)}
                      className="h-8 w-20 text-right font-mono tabular-nums text-xs ml-auto"
                    />
                  </TableCell>
                  <TableCell className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.unit_cost}
                      onChange={(e) => handleUpdateItem(index, 'unit_cost', parseFloat(e.target.value) || 0)}
                      className="h-8 w-24 text-right font-mono tabular-nums text-xs ml-auto"
                    />
                  </TableCell>
                  <TableCell className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      step="0.001"
                      value={item.cbm_per_unit}
                      onChange={(e) => handleUpdateItem(index, 'cbm_per_unit', parseFloat(e.target.value) || 0)}
                      className="h-8 w-20 text-right font-mono tabular-nums text-xs ml-auto"
                    />
                  </TableCell>
                  <TableCell className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.master_box_qty || 1}
                      onChange={(e) => handleUpdateItem(index, 'master_box_qty', parseInt(e.target.value) || 1)}
                      className="h-8 w-20 text-right font-mono tabular-nums text-xs font-semibold ml-auto"
                    />
                  </TableCell>
                  <TableCell className="py-2.5 px-3 text-right">
                    <Input
                      type="number"
                      value={item.order_multiple}
                      onChange={(e) => handleUpdateItem(index, 'order_multiple', parseInt(e.target.value) || 1)}
                      className="h-8 w-20 text-right font-mono tabular-nums text-xs ml-auto"
                    />
                  </TableCell>
                  <TableCell className="py-2.5 px-4 text-right">
                    <Input
                      type="number"
                      value={item.min_order_quantity}
                      onChange={(e) => handleUpdateItem(index, 'min_order_quantity', parseInt(e.target.value) || 1)}
                      className="h-8 w-20 text-right font-mono tabular-nums text-xs ml-auto"
                    />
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
