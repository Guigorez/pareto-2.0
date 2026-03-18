import React, { useState, useEffect, useCallback } from "react";
import { X, ChevronLeft, ChevronRight, Loader2, ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import api from "@/services/api";
import { startOfMonth, endOfMonth, format, subMonths } from "date-fns";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie
} from "recharts";

interface PresentationViewerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedMonth: Date; // e.g., date object set to the 1st of the chosen month
}

// Formatters
const fCurrency = (val: number) => `R$ ${val.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fNumber = (val: number) => val.toLocaleString("pt-BR");
const fPercent = (val: number) => `${val.toFixed(1)}%`;

export function PresentationViewer({ isOpen, onClose, selectedMonth }: PresentationViewerProps) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  const fetchPresentationData = useCallback(async () => {
    setLoading(true);
    try {
      const startDateStr = format(startOfMonth(selectedMonth), "yyyy-MM-dd");
      const endDateStr = format(endOfMonth(selectedMonth), "yyyy-MM-dd");

      // Slide 1 & 2: Sales General & Channels
      const salesRes = await api.get("/sales/dashboard", {
        params: { start_date: startDateStr, end_date: endDateStr },
      });

      // Slide 3 & 4: Top Products & Worst Margins
      const marginRes = await api.get("/sales/margin-analysis", {
        params: { start_date: startDateStr, end_date: endDateStr },
      });
      const allProducts = marginRes.data || [];

      const topProducts = [...allProducts]
        .sort((a, b) => b.total_revenue - a.total_revenue)
        .slice(0, 5);

      const worstMargins = [...allProducts]
        .filter(p => p.volume_sold > 0) // only stuff actually sold
        .sort((a, b) => a.margin_percent - b.margin_percent)
        .slice(0, 5);

      // Slide 5: Finance / DRE
      const dreRes = await api.get("/finance/dre", {
        params: {
          year: selectedMonth.getFullYear(),
          month: selectedMonth.getMonth() + 1,
          taxes_mode: "auto"
        },
      });

      // Slide 6: Inventory
      const invRes = await api.get("/inventory/analytics");

      setData({
        sales: salesRes.data,
        topProducts,
        worstMargins,
        finance: dreRes.data,
        inventory: invRes.data,
      });

    } catch (error) {
      console.error("Failed to fetch presentation data", error);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (isOpen) {
      fetchPresentationData();
      setCurrentSlide(0);
      document.body.style.overflow = "hidden"; // lock scroll
    } else {
      document.body.style.overflow = "unset";
    }
    return () => { document.body.style.overflow = "unset"; };
  }, [isOpen, fetchPresentationData]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "ArrowRight") nextSlide();
      if (e.key === "ArrowLeft") prevSlide();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentSlide]);

  const TOTAL_SLIDES = 6;

  const nextSlide = () => setCurrentSlide((p) => Math.min(p + 1, TOTAL_SLIDES - 1));
  const prevSlide = () => setCurrentSlide((p) => Math.max(p - 1, 0));

  if (!isOpen) return null;

  // --- SLIDE RENDERERS ---

  const renderSlide1 = () => (
    <div className="flex flex-col h-full justify-center space-y-12">
      <div className="text-center space-y-4">
        <h2 className="text-5xl font-bold text-white tracking-tight">Visão Geral de Vendas</h2>
        <p className="text-xl text-slate-400">Resumo da operação no período</p>
      </div>

      <div className="grid grid-cols-3 gap-8 px-12">
        <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-3xl text-center space-y-2 shadow-2xl">
          <p className="text-slate-400 font-medium uppercase tracking-widest text-sm">Faturamento Bruto</p>
          <p className="text-5xl font-bold text-emerald-400">{fCurrency(data.sales.kpis.total_revenue)}</p>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-3xl text-center space-y-2 shadow-2xl">
          <p className="text-slate-400 font-medium uppercase tracking-widest text-sm">Pedidos Realizados</p>
          <p className="text-5xl font-bold text-white">{fNumber(data.sales.kpis.total_orders)}</p>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-3xl text-center space-y-2 shadow-2xl">
          <p className="text-slate-400 font-medium uppercase tracking-widest text-sm">Ticket Médio</p>
          <p className="text-5xl font-bold text-blue-400">{fCurrency(data.sales.kpis.average_ticket)}</p>
        </div>
      </div>
    </div>
  );

  const renderSlide2 = () => {
    const channels = data.sales.channel_performance || [];
    const chartData = channels.map((c: any) => ({
      name: c.channel_name,
      Receita: c.revenue,
    })).sort((a: any, b: any) => b.Receita - a.Receita);

    return (
      <div className="flex flex-col h-full pt-12 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-4xl font-bold text-white tracking-tight">Faturamento por Canal</h2>
          <p className="text-lg text-slate-400">De onde veio o dinheiro?</p>
        </div>
        <div className="flex-1 px-20 pb-12">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 50, left: 50, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#334155" />
              <XAxis type="number" hide />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: '#e2e8f0', fontSize: 16 }} width={150} />
              <Tooltip
                formatter={(val: number | undefined) => fCurrency(val || 0)}
                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#fff' }}
              />
              <Bar dataKey="Receita" radius={[0, 8, 8, 0]} maxBarSize={60}>
                {chartData.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={index === 0 ? "#3b82f6" : "#475569"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const renderSlide3 = () => (
    <div className="flex flex-col h-full pt-12 space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-4xl font-bold text-white tracking-tight">Estrelas do Mês</h2>
        <p className="text-lg text-emerald-400">Os 5 produtos que mais geraram receita</p>
      </div>
      <div className="flex-1 px-24 pb-12">
        <div className="bg-slate-800/50 rounded-3xl border border-slate-700 overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-slate-900/50 text-slate-400 text-sm uppercase tracking-wider">
              <tr>
                <th className="p-6">Produto</th>
                <th className="p-6 text-right">Volume</th>
                <th className="p-6 text-right">Receita Total</th>
                <th className="p-6 text-right">Margem Real</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {data.topProducts.map((p: any, i: number) => (
                <tr key={i} className="hover:bg-slate-700/20 transition-colors">
                  <td className="p-6 text-white font-medium text-lg">{p.product_name}</td>
                  <td className="p-6 text-right text-slate-300 text-lg">{fNumber(p.volume_sold)} un</td>
                  <td className="p-6 text-right text-emerald-400 font-bold text-xl">{fCurrency(p.total_revenue)}</td>
                  <td className="p-6 text-right text-blue-400 font-bold text-xl">{fPercent(p.margin_percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderSlide4 = () => (
    <div className="flex flex-col h-full pt-12 space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-4xl font-bold text-rose-500 tracking-tight flex items-center justify-center gap-3">
          Atenção Necessária
        </h2>
        <p className="text-lg text-slate-400">Produtos com as piores margens de contribuição real no período</p>
      </div>
      <div className="flex-1 px-24 pb-12">
        <div className="bg-rose-950/20 rounded-3xl border border-rose-900/50 overflow-hidden shadow-[0_0_50px_-12px_rgba(225,29,72,0.2)]">
          <table className="w-full text-left">
            <thead className="bg-rose-950/40 text-rose-300 text-sm uppercase tracking-wider">
              <tr>
                <th className="p-6">Produto</th>
                <th className="p-6 text-right">Custo Médio</th>
                <th className="p-6 text-right">Preço Venda</th>
                <th className="p-6 text-right">Margem Real</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rose-900/30">
              {data.worstMargins.map((p: any, i: number) => (
                <tr key={i} className="hover:bg-rose-900/20 transition-colors">
                  <td className="p-6 text-white font-medium text-lg">{p.product_name}</td>
                  <td className="p-6 text-right text-slate-300 text-lg">{fCurrency(p.avg_cif_cost)}</td>
                  <td className="p-6 text-right text-slate-300 text-lg">{fCurrency(p.avg_sale_price)}</td>
                  <td className="p-6 text-right font-bold text-2xl flex items-center justify-end gap-2">
                    {p.margin_percent < 0 ? <ArrowDown className="text-rose-500 h-5 w-5" /> : null}
                    <span className={p.margin_percent < 0 ? "text-rose-500" : "text-amber-500"}>
                      {fPercent(p.margin_percent)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderSlide5 = () => {
    const dre = data.finance;
    return (
      <div className="flex flex-col h-full pt-12 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-4xl font-bold text-white tracking-tight">Saúde Financeira (DRE)</h2>
          <p className="text-lg text-slate-400">Como o faturamento se transforma em lucro</p>
        </div>

        <div className="flex-1 flex items-center justify-center px-12 pb-12">
          <div className="w-full max-w-4xl space-y-4">

            {/* Waterfall-style simplified view */}
            <div className="flex items-center justify-between p-6 bg-slate-800/40 border border-slate-700 rounded-2xl">
              <span className="text-xl text-slate-300">Receita Bruta</span>
              <span className="text-2xl font-bold text-white">{fCurrency(dre.gross_revenue)}</span>
            </div>

            <div className="flex justify-center"><ArrowDown className="text-slate-600 h-6 w-6" /></div>

            <div className="flex items-center justify-between p-6 bg-slate-800/60 border border-slate-600 rounded-2xl">
              <span className="text-xl text-slate-200">Margem Bruta (Após CMV)</span>
              <div className="text-right">
                <span className="text-2xl font-bold text-white block">{fCurrency(dre.gross_profit)}</span>
                <span className="text-sm font-medium text-emerald-400">
                  {fPercent((dre.gross_profit / dre.gross_revenue) * 100)} do Bruto
                </span>
              </div>
            </div>

            <div className="flex justify-center"><ArrowDown className="text-slate-600 h-6 w-6" /></div>

            <div className="flex items-center justify-between p-6 bg-blue-950/30 border border-blue-900/50 rounded-2xl">
              <span className="text-xl text-blue-200">EBITDA (Após Fixas/Variáveis)</span>
              <div className="text-right">
                <span className="text-2xl font-bold text-blue-400 block">{fCurrency(dre.ebitda)}</span>
                <span className="text-sm font-medium text-blue-300">
                  {fPercent((dre.ebitda / dre.gross_revenue) * 100)}
                </span>
              </div>
            </div>

            <div className="flex justify-center"><ArrowDown className="text-slate-600 h-6 w-6" /></div>

            <div className="flex items-center justify-between p-8 bg-emerald-950/40 border border-emerald-900/60 rounded-2xl shadow-[0_0_40px_-10px_rgba(52,211,153,0.2)]">
              <span className="text-2xl font-bold text-emerald-200">Lucro Líquido Final</span>
              <div className="text-right">
                <span className="text-4xl font-bold text-emerald-400 block">{fCurrency(dre.net_income)}</span>
                <span className="text-md font-bold text-emerald-300 bg-emerald-950 px-3 py-1 rounded-full mt-2 inline-block">
                  {fPercent((dre.net_income / dre.gross_revenue) * 100)} Margem Líquida
                </span>
              </div>
            </div>

          </div>
        </div>
      </div>
    );
  };

  const renderSlide6 = () => {
    const inv = data.inventory;
    return (
      <div className="flex flex-col h-full justify-center space-y-12">
        <div className="text-center space-y-4">
          <h2 className="text-5xl font-bold text-white tracking-tight">Raio-X do Estoque</h2>
          <p className="text-xl text-slate-400">Eficiência do capital imobilizado</p>
        </div>

        <div className="grid grid-cols-2 gap-8 px-24">
          <div className="bg-slate-800/50 border border-slate-700 p-10 rounded-3xl text-center space-y-4">
            <p className="text-slate-400 font-medium uppercase tracking-widest text-sm">GMROI</p>
            <p className="text-7xl font-bold text-white">{inv.gmroi.value}x</p>
            <p className="text-sm text-slate-500">Retorno p/ cada R$1 investido</p>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 p-10 rounded-3xl text-center space-y-4">
            <p className="text-slate-400 font-medium uppercase tracking-widest text-sm">Taxa Sell-Through</p>
            <p className="text-7xl font-bold text-blue-400">{inv.sell_through_rate.value}%</p>
            <p className="text-sm text-slate-500">Giro de estoque no período</p>
          </div>
        </div>

        <div className="px-24">
           <div className="bg-rose-950/20 border border-rose-900/50 p-6 rounded-2xl flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-rose-300 font-bold text-lg">Custo de Oportunidade (Ruptura)</p>
                <p className="text-rose-400/70 text-sm">Receita estimada perdida por falta de estoque em itens campeões</p>
              </div>
              <p className="text-3xl font-bold text-rose-500">{fCurrency(inv.opportunity_cost)}</p>
           </div>
        </div>
      </div>
    );
  };

  const slides = [
    renderSlide1,
    renderSlide2,
    renderSlide3,
    renderSlide4,
    renderSlide5,
    renderSlide6
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="h-16 border-b border-slate-800/50 flex items-center justify-between px-6 bg-slate-950/80 backdrop-blur-md relative z-10">
        <div className="flex items-center gap-3 opacity-60">
          <span className="text-xs font-bold tracking-widest text-slate-300 uppercase">Pareto ERP</span>
          <span className="w-1 h-1 rounded-full bg-slate-600"></span>
          <span className="text-xs text-slate-400">{format(selectedMonth, "MMMM yyyy")}</span>
        </div>

        {/* Progress Dots */}
        <div className="flex gap-2">
          {slides.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${i === currentSlide ? 'w-8 bg-blue-500' : 'w-2 bg-slate-800'}`}
            />
          ))}
        </div>

        <Button variant="ghost" size="icon" onClick={onClose} className="text-slate-400 hover:text-white hover:bg-slate-800 rounded-full">
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 relative overflow-hidden">
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center space-y-4">
            <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
            <p className="text-slate-400 animate-pulse">Compilando dados da operação...</p>
          </div>
        ) : (
          <div className="absolute inset-0 transition-opacity duration-500">
            {slides[currentSlide]()}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="h-20 flex items-center justify-center gap-6 pb-4">
        <Button
          variant="outline"
          size="icon"
          onClick={prevSlide}
          disabled={currentSlide === 0 || loading}
          className="h-12 w-12 rounded-full bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <span className="text-slate-500 font-mono text-sm">
          {currentSlide + 1} / {TOTAL_SLIDES}
        </span>
        <Button
          variant="outline"
          size="icon"
          onClick={nextSlide}
          disabled={currentSlide === TOTAL_SLIDES - 1 || loading}
          className="h-12 w-12 rounded-full bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <ChevronRight className="h-6 w-6" />
        </Button>
      </div>
    </div>
  );
}
