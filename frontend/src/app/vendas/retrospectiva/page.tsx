'use client'

import React, { useState, useEffect } from 'react'
import {
  CalendarRange,
  Presentation,
  LayoutGrid,
  RotateCcw,
  Sparkles,
  ShoppingBag,
  Target,
  Trophy,
  Clock,
  MapPin,
  TrendingUp,
  Share2,
  Copy,
  Check,
  FileDown,
} from 'lucide-react'
import api from '@/services/api'
import { MonthlyRetrospectiveResponse } from '@/types/retrospective'
import { generateRetrospectivePptx } from '@/lib/retrospective-pptx'
import { SalesHeatmap } from '@/components/modules/retrospective/SalesHeatmap'
import { RetrospectiveDeck } from '@/components/modules/retrospective/RetrospectiveDeck'
import { Spinner } from '@/components/ui/spinner'

const MONTH_OPTIONS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
]

export default function RetrospectivePage() {
  const currentDate = new Date()
  const currentYear = currentDate.getFullYear()
  const defaultMonth = currentDate.getDate() <= 5 ? (currentDate.getMonth() === 0 ? 12 : currentDate.getMonth()) : currentDate.getMonth() + 1
  const defaultYear = currentDate.getDate() <= 5 && currentDate.getMonth() === 0 ? currentYear - 1 : currentYear

  const [selectedYear, setSelectedYear] = useState<number>(defaultYear)
  const [selectedMonth, setSelectedMonth] = useState<number>(defaultMonth)
  const [viewMode, setViewMode] = useState<'overview' | 'presentation'>('overview')
  const [data, setData] = useState<MonthlyRetrospectiveResponse | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<boolean>(false)
  const [isExporting, setIsExporting] = useState<boolean>(false)

  const handleExportPptx = async () => {
    if (!data) return
    setIsExporting(true)
    try {
      await generateRetrospectivePptx(data)
    } catch (err) {
      console.error('Failed to export PPTX:', err)
    } finally {
      setIsExporting(false)
    }
  }

  const fetchRetrospective = async (year: number, month: number) => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await api.get<MonthlyRetrospectiveResponse>('/sales/analytics/retrospective', {
        params: { year, month },
      })
      setData(res.data)
    } catch (err: any) {
      console.error('Failed to load retrospective:', err)
      setError('Não foi possível carregar a retrospectiva para o período selecionado.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchRetrospective(selectedYear, selectedMonth)
  }, [selectedYear, selectedMonth])

  const formatBrl = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val)
  }

  const handleCopySummary = () => {
    if (!data) return
    const text = `📊 *Retrospectiva ${data.period.month_name} — Pareto*
💰 *Faturamento:* ${formatBrl(data.summary.total_revenue)} (${data.summary.total_orders} pedidos)
🎯 *Meta:* ${data.summary.target_achievement_pct ? `${data.summary.target_achievement_pct}% atingida` : 'Sem meta estipulada'}
🏆 *Melhor Dia:* ${data.summary.best_day ? `${data.summary.best_day.date} (${formatBrl(data.summary.best_day.revenue)})` : 'N/A'}
🕒 *Horário de Pico:* ${data.heatmap.peak_slot ? `${data.heatmap.peak_slot.weekday_name} às ${data.heatmap.peak_slot.hour}h` : 'N/A'}
⭐ *Score Operacional:* ${data.verdict.operational_score}/100 (${data.verdict.score_label})

*Próximos Passos:*
${data.verdict.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}`

    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div className="min-h-[85dvh] max-w-7xl mx-auto px-4 py-6 sm:px-6 sm:py-8 space-y-6 animate-page-enter">
      {/* Header & Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider">
            <span>Comercial</span>
            <span>•</span>
            <span className="text-primary font-medium flex items-center gap-1">
              <Sparkles className="h-3 w-3" /> Fechamento Mensal
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Retrospectiva do Mês
          </h1>
        </div>

        {/* Filters and View Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Month Selector */}
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card text-foreground cursor-pointer"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          {/* Year Selector */}
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card text-foreground cursor-pointer"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          {/* Mode Toggle */}
          <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'overview'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Visão Geral</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('presentation')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'presentation'
                  ? 'bg-card text-foreground shadow-xs font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Presentation className="w-3.5 h-3.5 text-primary" />
              <span>Apresentação (Slides)</span>
            </button>
          </div>

          {/* PPTX Export Button */}
          {data && (
            <button
              type="button"
              onClick={handleExportPptx}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition-colors cursor-pointer disabled:opacity-50"
              title="Baixar Apresentação PowerPoint (.pptx)"
            >
              <Presentation className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Gerando PPTX...' : 'Baixar PPTX'}</span>
            </button>
          )}

          {/* Copy Button */}
          {data && (
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title="Copiar Resumo"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Compartilhar</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Main Body */}
      {isLoading ? (
        <div className="flex min-h-[50dvh] w-full items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <Spinner size="lg" color="muted" />
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
              Consolidando dados operacionais do mês...
            </p>
          </div>
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl border border-destructive/20 bg-destructive/5 text-center space-y-3">
          <p className="text-sm text-destructive font-medium">{error}</p>
          <button
            type="button"
            onClick={() => fetchRetrospective(selectedYear, selectedMonth)}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-card border border-border hover:bg-muted text-foreground cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Tentar Novamente
          </button>
        </div>
      ) : !data ? null : viewMode === 'presentation' ? (
        /* Presentation Deck View */
        <div className="py-2">
          <RetrospectiveDeck data={data} />
        </div>
      ) : (
        /* Full Overview / Report View */
        <div className="space-y-6">
          {/* Top Banner & Quick Score */}
          <div className="p-6 rounded-2xl border border-border bg-card/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-mono text-primary font-bold uppercase tracking-wider">
                {data.period.month_name}
              </span>
              <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                Fechamento Operacional e Desempenho
              </h2>
              <p className="text-xs text-muted-foreground">
                Resumo estratégico consolidando vendas, tráfego, mapa de horários e metas.
              </p>
            </div>

            <div className="flex items-center gap-4 bg-muted/30 p-3 rounded-xl border border-border/50 shrink-0">
              <div className="text-right">
                <span className="text-[10px] font-mono uppercase text-muted-foreground block">
                  Score de Saúde
                </span>
                <span className="text-sm font-bold text-foreground">
                  {data.verdict.score_label}
                </span>
              </div>
              <div className="w-12 h-12 rounded-full border-2 border-primary flex items-center justify-center bg-card font-black text-lg text-primary">
                {data.verdict.operational_score}
              </div>
            </div>
          </div>

          {/* 4 Macro KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between gap-2 shadow-2xs">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                Faturamento
              </span>
              <h3 className="text-2xl font-extrabold text-foreground">
                {formatBrl(data.summary.total_revenue)}
              </h3>
              <p className="text-xs text-muted-foreground">
                {data.summary.revenue_growth_pct !== null && (
                  <span
                    className={
                      data.summary.revenue_growth_pct >= 0
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : 'text-rose-500 font-semibold'
                    }
                  >
                    {data.summary.revenue_growth_pct >= 0 ? '+' : ''}
                    {data.summary.revenue_growth_pct}% vs mês anterior
                  </span>
                )}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between gap-2 shadow-2xs">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                Total de Pedidos
              </span>
              <h3 className="text-2xl font-extrabold text-foreground">
                {data.summary.total_orders.toLocaleString('pt-BR')}
              </h3>
              <p className="text-xs text-muted-foreground">
                Ticket Médio: <strong className="text-foreground">{formatBrl(data.summary.avg_ticket)}</strong>
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between gap-2 shadow-2xs">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                Meta Mensal
              </span>
              <h3 className="text-2xl font-extrabold text-foreground">
                {data.summary.target_achievement_pct ? `${data.summary.target_achievement_pct}%` : 'N/A'}
              </h3>
              <p className="text-xs text-muted-foreground">
                {data.summary.target_revenue
                  ? `Meta de ${formatBrl(data.summary.target_revenue)}`
                  : 'Sem meta cadastrada'}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card flex flex-col justify-between gap-2 shadow-2xs">
              <span className="text-xs font-mono uppercase text-muted-foreground">
                Melhor Dia do Mês
              </span>
              <h3 className="text-2xl font-extrabold text-foreground">
                {data.summary.best_day ? formatBrl(data.summary.best_day.revenue) : 'N/A'}
              </h3>
              <p className="text-xs text-muted-foreground">
                {data.summary.best_day
                  ? `${data.summary.best_day.weekday}, dia ${data.summary.best_day.day_of_month}`
                  : 'Sem vendas'}
              </p>
            </div>
          </div>

          {/* Section: The GitHub-Style Sales Heatmap */}
          <div className="p-5 sm:p-6 rounded-2xl border border-border bg-card shadow-xs">
            <SalesHeatmap data={data.heatmap} />
          </div>

          {/* Section: Podium & Channels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* SKU Podium */}
            <div className="p-5 sm:p-6 rounded-2xl border border-border bg-card space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Pódio dos SKUs
                </h3>
                <span className="text-xs text-muted-foreground">Destaques do Catálogo</span>
              </div>

              <div className="space-y-3">
                {data.podium.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-border/60 bg-muted/10 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[10px] font-mono uppercase font-bold text-muted-foreground">
                        {item.metric_label}
                      </span>
                      <p className="font-bold text-foreground truncate" title={item.name}>
                        {item.name}
                      </p>
                      <span className="text-[11px] text-muted-foreground font-mono">
                        SKU: {item.sku}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-extrabold text-foreground block">
                        {item.metric_value}
                      </span>
                      {item.secondary_info && (
                        <span className="text-[10px] text-muted-foreground block">
                          {item.secondary_info}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Channels & Marketplaces */}
            <div className="p-5 sm:p-6 rounded-2xl border border-border bg-card space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-primary" />
                  Canais & Marketplaces
                </h3>
                <span className="text-xs text-muted-foreground">Divisão de Faturamento</span>
              </div>

              <div className="space-y-3">
                {data.channels.map((ch, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-border/60 bg-muted/10 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">{ch.channel}</span>
                      <span className="font-extrabold text-foreground font-mono">
                        {formatBrl(ch.revenue)} ({ch.share_pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.min(ch.share_pct, 100)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{ch.orders_count} pedidos</span>
                      <span>Ticket médio: {formatBrl(ch.avg_ticket)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section: Actionable Recommendations */}
          <div className="p-5 sm:p-6 rounded-2xl border border-border bg-primary/5 space-y-3">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              Diretrizes Recomendadas para o Próximo Mês
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {data.verdict.recommendations.map((rec, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl border border-border bg-card/80 text-xs leading-relaxed space-y-1.5 shadow-2xs"
                >
                  <span className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold font-mono inline-flex items-center justify-center">
                    {i + 1}
                  </span>
                  <p className="text-foreground font-medium">{rec}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
