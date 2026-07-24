"use client";

import React from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { TrendingUp, TrendingDown } from "lucide-react";

export function Proposal8_DenseSparklines() {
  const months = MOCK_SOP_DATA[0].months;

  // A very simple mock sparkline just using inline CSS blocks for demonstration
  const renderSparkline = (data: number[]) => {
    const max = Math.max(...data, 1); // avoid div by 0
    return (
      <div className="flex items-end h-6 gap-[1px] w-16">
        {data.map((val, i) => {
          const height = `${(val / max) * 100}%`;
          return (
            <div 
              key={i} 
              className="w-full bg-indigo-300 dark:bg-indigo-700/50 rounded-t-sm opacity-80"
              style={{ height }}
              title={`Mês ${i+1}: ${val}`}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-black text-xs">
      <div className="p-4 border-b border-slate-200 dark:border-white/10 shrink-0">
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 8: Densa 4.0 (Sparklines)
          <span className="text-[10px] font-normal px-2 py-1 bg-indigo-100 text-indigo-700 rounded-full">Foco: Tendências Visuais</span>
        </h2>
        <p className="text-slate-500 mt-1">
          A tabela densa original, mas com uma coluna extra fixa à esquerda contendo um micro-gráfico da tendência de vendas anual, reduzindo a necessidade de ler os números mês a mês para entender o comportamento do produto.
        </p>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse">
          <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-10">
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[250px] min-w-[250px]">
                Produto
              </th>
              <th className="sticky left-[250px] bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-20">
                Tend.
              </th>
              {months.map((m, i) => (
                <th key={i} className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-2 text-center" colSpan={4}>
                  Mês {m.month}/{m.year}
                </th>
              ))}
            </tr>
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-1 text-left">
                Métricas
              </th>
              <th className="sticky left-[250px] bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-1 text-left">
                <span className="sr-only">Gráfico</span>
              </th>
              {months.map((m, i) => (
                <React.Fragment key={i}>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-slate-500 font-medium w-16">Vend.</th>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-slate-500 font-medium w-16">Estq.</th>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-slate-500 font-medium w-16">Proj.</th>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-blue-600 font-medium w-16 bg-blue-50/30 dark:bg-blue-900/10">Comp.</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {MOCK_SOP_DATA.map((row) => {
              const salesData = row.months.map(m => m.target_qty);
              
              return (
                <tr key={row.material_id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors group">
                  <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-200 dark:border-white/10 px-3 py-1 font-medium truncate max-w-[250px]" title={row.material_name}>
                    <div className="flex flex-col">
                      <span className="text-slate-800 dark:text-white truncate">{row.material_name}</span>
                      <span className="text-[10px] text-slate-400">{row.material_sku}</span>
                    </div>
                  </td>
                  <td className="sticky left-[250px] bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 align-middle">
                    {renderSparkline(salesData)}
                  </td>
                  {row.months.map((m, i) => {
                    const isLowStock = m.projected_stock < 0;
                    return (
                      <React.Fragment key={i}>
                        <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                          {m.target_qty}
                        </td>
                        <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                          {m.physical_stock}
                        </td>
                        <td className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-medium ${isLowStock ? 'text-red-500 bg-red-50 dark:bg-red-950/30' : 'text-slate-800 dark:text-white'}`}>
                          {m.projected_stock}
                        </td>
                        <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-blue-600 font-bold bg-blue-50/30 dark:bg-blue-900/10">
                          {m.planned_purchase_qty > 0 ? m.planned_purchase_qty : '-'}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
