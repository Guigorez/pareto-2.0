"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { InventoryItem } from "@/types/inventory";
import { useProductTrends } from "@/hooks/use-sales";
import { Loader2 } from "lucide-react";

interface PerformanceComboChartProps {
  product?: InventoryItem | null;
}

export function PerformanceComboChart({ product }: PerformanceComboChartProps) {
  const searchParams = useSearchParams();
  const endDateStr = searchParams.get('end_date');
  
  // Use the endDate from URL or default to today
  const endDate = endDateStr ? new Date(endDateStr) : new Date();

  // Fetch top 100 products trends to find our selected product's trend
  const { data: trends, isLoading } = useProductTrends({ endDate, top_n: 100 });

  const data = useMemo(() => {
    if (!trends || !product) return [];
    
    const trend = trends.find(t => 
      t.product_name.trim().toLowerCase() === product.product_name?.trim().toLowerCase()
    );
    
    if (trend) {
      return trend.series.map(point => {
        // Adjust for timezone offset if date is parsed incorrectly
        const [year, month, day] = point.date.split("-").map(Number);
        const dateObj = new Date(year, month - 1, day);
        
        return {
          date: format(dateObj, "dd/MM", { locale: ptBR }),
          fullDate: format(dateObj, "dd/MM/yyyy"),
          qtdVendida: point.items,
          valorVendido: point.revenue,
        };
      });
    }
    
    return [];
  }, [trends, product]);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

  if (isLoading) {
    return (
      <div className="w-full h-full min-h-[350px] bg-white border border-slate-200 p-4 pt-6 flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        <span className="mt-4 text-sm text-slate-500 font-medium">Carregando evolução de vendas...</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-[350px] bg-white border border-slate-200 p-4 pt-6">
      <div className="mb-4">
        <h3 className="font-bold text-slate-900 tracking-tight text-lg">Evolução de Vendas</h3>
      </div>
      
      {data.length === 0 ? (
        <div className="flex h-[250px] w-full flex-col items-center justify-center rounded-xl bg-slate-50 border border-slate-200 border-dashed">
          <span className="text-sm font-medium text-slate-500">Nenhum dado de venda no período</span>
        </div>
      ) : (
        <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 20, right: 20, bottom: 20, left: 20 }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis 
              dataKey="date" 
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
              dy={10}
            />
            <YAxis 
              yAxisId="left" 
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
              dx={-10}
            />
            <YAxis 
              yAxisId="right" 
              orientation="right" 
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) => `R$ ${(val/1000).toFixed(0)}k`}
              tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
              dx={10}
            />
             <Tooltip
              contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              formatter={(value: any, name: any) => {
                if (name === "Valor Vendido") return [formatCurrency(Number(value || 0)), name];
                return [value, name];
              }}
              labelFormatter={(label) => `Data: ${label}`}
            />
            <Legend wrapperStyle={{ paddingTop: '20px' }} iconType="circle" />
            
            <Bar 
              yAxisId="left" 
              dataKey="qtdVendida" 
              name="Quantidade vendida" 
              fill="#0f172a" 
              radius={[2, 2, 0, 0]} 
              maxBarSize={40}
            />
            <Line 
              yAxisId="right" 
              type="monotone" 
              dataKey="valorVendido" 
              name="Valor Vendido" 
              stroke="#3b82f6" 
              strokeWidth={3}
              dot={{ r: 4, strokeWidth: 2 }}
              activeDot={{ r: 6, strokeWidth: 0 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      )}
    </div>
  );
}
