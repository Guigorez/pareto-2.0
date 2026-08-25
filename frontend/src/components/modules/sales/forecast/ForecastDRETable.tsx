import React from "react";
import { ForecastScenario, MonthlyData } from "./ForecastTypes";
import { CalculatedMonth } from "./ForecastEngine";
import { Edit2 } from "lucide-react";

interface ForecastDRETableProps {
  scenario: ForecastScenario;
  calculatedData: CalculatedMonth[];
  onUpdateMonth: (monthIndex: number, field: keyof MonthlyData, value: number) => void;
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val);
};

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function ForecastDRETable({ scenario, calculatedData, onUpdateMonth }: ForecastDRETableProps) {
  
  const renderEditableRow = (label: string, field: keyof MonthlyData, icon?: React.ReactNode, isBold = false) => {
    return (
      <tr className="hover:bg-white/[0.02] border-b border-white/5 last:border-0 group">
        <td className={`py-3 px-4 text-sm ${isBold ? 'font-bold text-white' : 'font-medium text-white/40'} flex items-center gap-2 sticky left-0 bg-[#050505] group-hover:bg-white/[0.02] z-10 border-r border-white/[0.08] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]`}>
          {icon} {label}
          <Edit2 className="w-3 h-3 text-white/20 opacity-0 group-hover:opacity-100 transition-opacity" />
        </td>
        {scenario.months.map((m, i) => (
          <td key={i} className="px-2 py-2 min-w-[120px]">
            <div className="flex items-center justify-center">
              <input 
                type="number"
                className="w-full px-1 py-1 text-sm text-center bg-transparent border-0 text-white/60 focus:text-white focus:ring-0 outline-none hover:bg-white/[0.02] transition-colors rounded"
                value={(m[field] as number) || ''}
                onChange={(e) => onUpdateMonth(i, field, Number(e.target.value) || 0)}
                placeholder="0"
              />
            </div>
          </td>
        ))}
      </tr>
    );
  };

  const renderCalculatedRow = (label: string, field: keyof CalculatedMonth, isBold = false, isHighlight = false, isNegative = false, isGreen = false) => {
    return (
      <tr className={`border-b border-white/5 last:border-0 ${isHighlight ? 'bg-white/[0.03]' : ''}`}>
        <td className={`py-3 px-4 text-sm ${isBold ? 'font-bold text-white' : isGreen ? 'font-semibold text-emerald-500' : 'font-medium text-white/40'} sticky left-0 ${isHighlight ? 'bg-white/[0.03]' : 'bg-[#050505]'} z-10 border-r border-white/[0.08] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]`}>
          {label}
        </td>
        {calculatedData.map((calc, i) => {
          const val = calc[field] as number;
          return (
            <td key={i} className={`px-4 py-3 text-sm text-center ${isBold ? 'font-bold text-white' : isGreen ? 'text-emerald-500' : val < 0 ? 'text-rose-600' : isNegative ? 'text-white/40' : 'text-white/80'} min-w-[120px]`}>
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
        <thead>
          <tr className="bg-black/40 border-b border-white/[0.08]">
            <th className="py-3 px-4 text-sm font-semibold text-white/40 sticky left-0 z-20 bg-black/40 border-r border-white/[0.08] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
              Métricas (DRE)
            </th>
            {MONTHS.map(m => (
              <th key={m} className="py-3 px-4 text-sm font-semibold text-white/40 text-center min-w-[120px]">
                {m}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {/* Faturamento Bruto */}
          {renderCalculatedRow("Faturamento Bruto", "grossRevenue", true)}
          
          {/* Deduções */}
          {renderCalculatedRow("Comissões", "commissions", false, false, true)}
          {renderCalculatedRow("Frete", "freight", false, false, true)}
          
          {/* Faturamento Líquido */}
          {renderCalculatedRow("Faturamento Líquido", "netRevenue", false, false, false, true)}
          
          {/* Deduções / Despesas pós faturamento líquido */}
          {renderCalculatedRow("Impostos", "taxes", false, false, true)}
          {renderEditableRow("Custos Fixos", "fixedCosts")}
          {renderEditableRow("Ads", "variableCosts")}
          {renderEditableRow("Lisa Variável", "lisaVariable")}
          
          {/* Receita Bruta */}
          {renderCalculatedRow("Receita Bruta", "customGrossProfit", true, true)}
          
          {/* CMV */}
          {renderCalculatedRow("CMV", "cogs", false, false, true)}
          
          {/* Lucro Líquido */}
          {renderCalculatedRow("Lucro Líquido", "customNetProfit", true)}
          {renderCalculatedRow("Lucro Líquido Real", "realNetProfit", true, true)}
        </tbody>
      </table>
    </div>
  );
}
