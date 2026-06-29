import React, { useState } from "react";
import { ForecastScenario, MonthlyData } from "./ForecastTypes";
import { CalculatedMonth } from "./ForecastEngine";
import { Edit2, Maximize2, Minimize2 } from "lucide-react";

interface ForecastCashflowTableProps {
  scenario: ForecastScenario;
  calculatedData: CalculatedMonth[];
  onUpdateMonth: (monthIndex: number, field: keyof MonthlyData, value: any) => void;
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(val);
};

const formatNumber = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(val);
};

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function ForecastCashflowTable({ scenario, calculatedData, onUpdateMonth }: ForecastCashflowTableProps) {
  const [expandedMonths, setExpandedMonths] = useState<Set<number>>(new Set());

  const toggleMonth = (mIdx: number) => {
    const next = new Set(expandedMonths);
    if (next.has(mIdx)) next.delete(mIdx);
    else next.add(mIdx);
    setExpandedMonths(next);
  };

  const handleUpdateWeek = (monthIndex: number, field: keyof MonthlyData, weekIndex: number, value: number) => {
    const currentArray = [...(scenario.months[monthIndex][field] as number[] || [0,0,0,0])];
    currentArray[weekIndex] = value;
    onUpdateMonth(monthIndex, field, currentArray);
  };

  const renderEditableRow = (label: string, field: keyof MonthlyData, icon?: React.ReactNode, isBold = false) => {
    return (
      <tr className="border-b border-white/5 last:border-0 group">
        <td className={`py-3 px-4 text-sm ${isBold ? 'font-bold text-white' : 'font-medium text-white/80'} sticky left-0 bg-[#050505] group-hover:bg-white/[0.02] z-10 border-r border-white/[0.08] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]`}>
          {label}
        </td>
        {scenario.months.map((m, i) => {
          const isExpanded = expandedMonths.has(i);
          const weeksArray = (m[field] as number[]) || [0, 0, 0, 0];
          
          if (isExpanded) {
            return [0, 1, 2, 3].map((w) => (
              <td key={`${i}-${w}`} className={`px-4 py-3 min-w-[100px] bg-[#050505] ${w === 0 ? 'border-l border-white/5' : ''} ${w === 3 ? 'border-r border-white/5' : ''}`}>
                <div className="flex items-center justify-center">
                  <input 
                    type="number"
                    className="w-full px-1 py-1 text-sm text-center bg-transparent border-0 text-white/60 focus:text-white focus:ring-0 outline-none hover:bg-white/[0.02] transition-colors rounded"
                    value={weeksArray[w] || ''}
                    onChange={(e) => handleUpdateWeek(i, field, w, Number(e.target.value) || 0)}
                    placeholder="0"
                  />
                </div>
              </td>
            ));
          }

          // Collapsed state
          const sum = weeksArray.reduce((a, b) => a + b, 0);
          return (
            <td key={i} className="px-4 py-3 min-w-[120px] text-center group-hover:bg-white/[0.01] transition-colors cursor-pointer" onClick={() => toggleMonth(i)} title="Clique para editar as semanas">
              <span className="text-sm font-medium text-white/30 border-b border-dashed border-white/20 pb-0.5">{formatCurrency(sum)}</span>
            </td>
          );
        })}
      </tr>
    );
  };

  const renderCalculatedRow = (label: string, field: keyof CalculatedMonth, weekField: keyof CalculatedMonth['weeks'][0], isBold = false, isHighlight = false, isNegative = false, isGreen = false) => {
    return (
      <tr className={`border-b border-white/5 last:border-0 ${isHighlight ? 'bg-white/[0.03]' : ''} group`}>
        <td className={`py-3 px-4 text-sm ${isBold ? 'font-bold text-white' : isGreen ? 'font-semibold text-emerald-500' : 'font-medium text-white/40'} sticky left-0 ${isHighlight ? 'bg-white/[0.03]' : 'bg-[#050505] group-hover:bg-white/[0.02]'} z-10 border-r border-white/[0.08] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]`}>
          {label}
        </td>
        {calculatedData.map((calc, i) => {
          const isExpanded = expandedMonths.has(i);
          
          if (isExpanded) {
            return calc.weeks.map((wk, w) => {
              const val = wk[weekField] as number;
              return (
                <td key={`${i}-${w}`} className={`px-4 py-3 text-sm text-center bg-[#050505] ${w === 0 ? 'border-l border-white/5' : ''} ${w === 3 ? 'border-r border-white/5' : ''} ${isBold ? 'font-bold' : ''} ${val < 0 ? 'text-rose-600' : isNegative ? 'text-white/40' : 'text-white/60'} min-w-[100px]`}>
                  {formatNumber(val)}
                </td>
              );
            });
          }

          // Collapsed state
          const val = calc[field] as number;
          return (
            <td key={i} className={`px-4 py-3 text-sm text-center group-hover:bg-white/[0.01] transition-colors ${isBold ? 'font-bold' : ''} ${val < 0 ? 'text-rose-600' : isNegative ? 'text-white/40' : 'text-white/80'} min-w-[120px]`}>
              {formatCurrency(val)}
            </td>
          );
        })}
      </tr>
    );
  };

  return (
    <div className="w-full overflow-x-auto pb-4 rounded-lg border border-white/[0.08]">
      <table className="w-full text-left border-collapse">
        <thead className="sticky top-0 z-30">
          <tr className="bg-black/40 border-b border-white/[0.08]">
            <th rowSpan={expandedMonths.size > 0 ? 2 : 1} className="py-3 px-4 text-sm font-semibold text-white/80 sticky left-0 z-20 bg-black/40 border-r border-white/[0.08] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)] min-w-[200px] align-middle">
              <div className="flex items-center justify-between">
                <span>Métricas (Fluxo)</span>
              </div>
            </th>
            {MONTHS.map((m, i) => {
              const isExpanded = expandedMonths.has(i);
              if (isExpanded) {
                return (
                  <th key={m} colSpan={4} className="py-3 px-4 text-sm font-bold text-white text-center bg-[#130f25] border-l border-r border-[#1a1532] cursor-pointer" onClick={() => toggleMonth(i)}>
                    <div className="flex items-center justify-center gap-2">
                      <span className="uppercase tracking-wider">{m}</span>
                      <span className="text-indigo-400 text-xs font-normal">[-]</span>
                    </div>
                  </th>
                );
              }
              return (
                <th key={m} rowSpan={expandedMonths.size > 0 ? 2 : 1} className="py-3 px-4 text-sm font-semibold text-white/80 text-center min-w-[120px] hover:bg-slate-200/5 transition-colors cursor-pointer align-middle" onClick={() => toggleMonth(i)} title="Expandir Mês">
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-medium text-white/80">{m}</span>
                    <span className="text-white/40 text-xs font-normal">[+]</span>
                  </div>
                </th>
              );
            })}
          </tr>
          {expandedMonths.size > 0 && (
            <tr className="bg-black/40 border-b border-white/[0.08]">
              {MONTHS.map((m, i) => {
                const isExpanded = expandedMonths.has(i);
                if (isExpanded) {
                  return (
                    <React.Fragment key={`${m}-weeks`}>
                      <th className="py-2 px-4 text-xs font-semibold text-white/40 text-center min-w-[100px] border-l border-white/5">S1</th>
                      <th className="py-2 px-4 text-xs font-semibold text-white/40 text-center min-w-[100px]">S2</th>
                      <th className="py-2 px-4 text-xs font-semibold text-white/40 text-center min-w-[100px]">S3</th>
                      <th className="py-2 px-4 text-xs font-semibold text-white/40 text-center min-w-[100px] border-r border-white/5">S4</th>
                    </React.Fragment>
                  );
                }
                return null;
              })}
            </tr>
          )}
        </thead>
        <tbody>
          {renderCalculatedRow("(+) SALDO", "startingBalance", "startingBalance", true, false, false)}
          {renderEditableRow("(+) APORTE", "aporteWeeks")}
          {renderEditableRow("(+) EMPRÉSTIMO", "emprestimoWeeks")}
          {renderCalculatedRow("(-) Operações", "inventoryPurchases", "inventoryPurchases", false, false, false, true)}
          {renderCalculatedRow("(-) DESPESAS", "totalCashExpenses", "totalCashExpenses", false, false, false)}
          
          {/* Resultado */}
          {renderCalculatedRow("Saldo Final", "endingBalance", "endingBalance", true, true)}
        </tbody>
      </table>
    </div>
  );
}
