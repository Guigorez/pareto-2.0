"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

// Dados simulados de Faturamento
const MOCK_DATA = [
  { uf: "SP", ML: 45000, Shopee: 18000, Amazon: 35000, Olist: 12000 },
  { uf: "RJ", ML: 15000, Shopee: 14000, Amazon: 9000, Olist: 5000 },
  { uf: "MG", ML: 12000, Shopee: 11000, Amazon: 7000, Olist: 6000 },
  { uf: "PR", ML: 9000, Shopee: 6000, Amazon: 5000, Olist: 4000 },
  { uf: "SC", ML: 8500, Shopee: 4000, Amazon: 4500, Olist: 3000 },
  { uf: "BA", ML: 5000, Shopee: 12000, Amazon: 2000, Olist: 1500 },
  { uf: "CE", ML: 3000, Shopee: 9000, Amazon: 1000, Olist: 1000 },
  { uf: "PE", ML: 4000, Shopee: 8000, Amazon: 1500, Olist: 1200 },
  { uf: "RS", ML: 7000, Shopee: 3000, Amazon: 4000, Olist: 3000 },
  { uf: "DF", ML: 6000, Shopee: 2000, Amazon: 3000, Olist: 2000 },
];

const CHANNELS = ["ML", "Shopee", "Amazon", "Olist"];
const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { notation: "compact", compactDisplay: "short" }).format(val);

export default function SandboxGeoPage() {
  
  // Encontrar o maior valor global para criar a escala de cor (100% opacity)
  const maxValue = useMemo(() => {
    let max = 0;
    MOCK_DATA.forEach(row => {
      CHANNELS.forEach(ch => {
        if (row[ch as keyof typeof row] > max) max = row[ch as keyof typeof row] as number;
      });
    });
    return max;
  }, []);

  return (
    <div className="p-8 max-w-[900px] mx-auto space-y-12 bg-slate-50 min-h-screen">
      <div className="flex flex-col gap-2 border-b pb-4">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Sandbox: Heatmap Verdadeiro</h1>
          <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Matriz de Faturamento (UF x Canal)</p>
      </div>

      <div className="p-6 border border-slate-200 rounded-2xl bg-white shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] ring-1 ring-slate-900/5 overflow-x-auto">
        
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="p-3 text-left w-20"></th>
              {CHANNELS.map(ch => (
                <th key={ch} className="p-3 text-center text-[10px] font-black uppercase tracking-widest text-slate-500 w-32 border-b border-slate-100">
                  {ch}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MOCK_DATA.map((row, i) => (
              <tr key={row.uf} className="group">
                <td className="p-3 text-[11px] font-black tracking-widest text-slate-400 group-hover:text-slate-900 transition-colors uppercase border-r border-slate-50">
                  {row.uf}
                </td>
                {CHANNELS.map(ch => {
                  const val = row[ch as keyof typeof row] as number;
                  const intensity = val / maxValue;
                  
                  // Calculando bg dinâmico
                  // Podemos usar tailwind arbitary values ou inline style para opacity
                  return (
                    <td key={ch} className="p-1">
                      <div 
                        className="relative h-12 w-full rounded-md flex items-center justify-center transition-all hover:scale-105 hover:shadow-md cursor-crosshair group/cell"
                      >
                        {/* Camada de Cor baseada na densidade */}
                        <div 
                          className="absolute inset-0 rounded-md"
                          style={{ 
                            backgroundColor: '#0f172a', // Cor principal do SaaS
                            opacity: Math.max(0.04, intensity) // Minimo 4% para mostrar o quadrado
                          }}
                        />
                        
                        {/* Texto */}
                        <span className={cn(
                          "relative z-10 text-[11px] font-mono font-bold font-black",
                          intensity > 0.4 ? "text-white" : "text-slate-700"
                        )}>
                          R${formatCurrency(val)}
                        </span>

                        {/* Tooltip escondido (Opcional, com Tailwind group-hover) */}
                        <div className="absolute opacity-0 group-hover/cell:opacity-100 transition-opacity z-50 bottom-full mb-2 bg-slate-900 text-white text-[10px] py-1 px-2 rounded-lg whitespace-nowrap pointer-events-none shadow-xl border border-slate-700">
                          {row.uf} - {ch}: R$ {new Intl.NumberFormat('pt-BR').format(val)}
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        
        {/* Legenda de Gradiente */}
        <div className="mt-8 flex items-center gap-4 text-[9px] font-bold uppercase tracking-widest text-slate-400 justify-end pr-4">
          <span>Menos Relevante</span>
          <div className="w-48 h-3 rounded-full bg-gradient-to-r from-slate-100 to-slate-900" />
          <span>Muito Forte</span>
        </div>

      </div>
    </div>
  )
}
