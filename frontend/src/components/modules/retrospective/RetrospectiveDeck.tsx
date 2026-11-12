'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  X,
  Trophy,
  Target,
  ShoppingBag,
  MapPin,
  Megaphone,
  CheckCircle2,
  Copy,
  Check,
  Award,
  Layers,
  Flame,
  ArrowUpRight,
  ArrowDownRight,
  Presentation,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { BareButton, Button } from "@/components/ui/button"
import { MonthlyRetrospectiveResponse } from '@/types/retrospective'
import { generateRetrospectivePptx } from '@/lib/retrospective-pptx'
import { SalesHeatmap } from './SalesHeatmap'

interface RetrospectiveDeckProps {
  data: MonthlyRetrospectiveResponse
  onClose?: () => void
}

export function RetrospectiveDeck({ data, onClose }: RetrospectiveDeckProps) {
  const [currentSlide, setCurrentSlide] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [copied, setCopied] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const handleExportPptx = async () => {
    setIsExporting(true)
    try {
      await generateRetrospectivePptx(data)
    } catch (err) {
      console.error('Failed to export PPTX:', err)
    } finally {
      setIsExporting(false)
    }
  }

  const TOTAL_SLIDES = 8

  const slideTitles = [
    'O Grande Panorama',
    'Ritmo de Vendas (Heatmap)',
    'Pódio dos Produtos',
    'Batalha de Canais',
    'Raio-X do Brasil',
    'Motor de Tráfego & Ads',
    'Pós-Venda & Reembolsos',
    'O Veredito do Mês',
  ]

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % TOTAL_SLIDES)
  }, [TOTAL_SLIDES])

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + TOTAL_SLIDES) % TOTAL_SLIDES)
  }, [TOTAL_SLIDES])

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault()
        nextSlide()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prevSlide()
      } else if (e.key === 'Escape' && onClose) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [nextSlide, prevSlide, onClose])

  // Autoplay timer
  useEffect(() => {
    if (!isPlaying) return
    const timer = setInterval(() => {
      nextSlide()
    }, 7000)
    return () => clearInterval(timer)
  }, [isPlaying, nextSlide])

  const formatBrl = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val)
  }

  const handleCopySummary = () => {
    const text = `📊 *Retrospectiva ${data.period.month_name} — Pareto*
💰 *Faturamento Total:* ${formatBrl(data.summary.total_revenue)} (${data.summary.total_orders} pedidos)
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
    <div className="relative flex flex-col justify-between w-full h-full min-h-[640px] max-h-[85vh] bg-white dark:bg-[#131316] text-foreground rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800/80 shadow-2xl select-none">
      {/* Top Header: Progress Bar & Controls */}
      <div className="p-4 sm:p-5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 backdrop-blur-sm flex flex-col gap-3">
        {/* Story Progress Indicators */}
        <div className="grid grid-cols-8 gap-1.5 w-full">
          {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
            <BareButton
              key={idx}
              type="button"
              onClick={() => setCurrentSlide(idx)}
              className="h-1.5 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-all cursor-pointer"
              title={`Ir para slide ${idx + 1}: ${slideTitles[idx]}`}
            >
              <div
                className={`h-full transition-all duration-300 ${
                  idx === currentSlide
                    ? 'bg-indigo-500'
                    : idx < currentSlide
                      ? 'bg-indigo-500/45'
                      : 'bg-transparent'
                }`}
              />
            </BareButton>
          ))}
        </div>

        {/* Title Bar & Slide Tools */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Badge variant="indigo" size="xs" className="font-mono">
              Slide {currentSlide + 1} de {TOTAL_SLIDES}
            </Badge>
            <h2 className="text-sm sm:text-base font-semibold text-foreground">
              {slideTitles[currentSlide]}
            </h2>
            <span className="text-xs text-muted-foreground hidden md:inline">
              • {data.period.month_name}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Export PPTX Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportPptx}
              disabled={isExporting}
              title="Baixar Apresentação PowerPoint (.pptx)"
            >
              <Presentation className="w-3.5 h-3.5 text-indigo-500" />
              <span className="hidden sm:inline">
                {isExporting ? 'Gerando PPTX...' : 'Baixar PPTX'}
              </span>
            </Button>

            {/* Copy Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopySummary}
              title="Copiar Resumo para WhatsApp"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400 font-semibold">
                    Copiado!
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Copiar</span>
                </>
              )}
            </Button>

            {/* Play / Pause Autoplay */}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => setIsPlaying(!isPlaying)}
              title={isPlaying ? 'Pausar apresentação' : 'Iniciar autoplay'}
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
            </Button>

            {/* Close Button if modal */}
            {onClose && (
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={onClose}
                className="hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 ml-1"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Slide Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-4xl mx-auto">
          {/* SLIDE 0: O GRANDE PANORAMA */}
          {currentSlide === 0 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Fechamento Oficial
                </Badge>
                <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-foreground">
                  Como foi o mês de {data.period.month_name}?
                </h1>
                <p className="text-sm text-muted-foreground">
                  Visão consolidada de receita, volume de vendas e alcance da meta operacional.
                </p>
              </div>

              {/* Big KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                {/* Revenue Card */}
                <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-3 shadow-xs">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium">
                      Faturamento Líquido
                    </span>
                    <ShoppingBag className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                      {formatBrl(data.summary.total_revenue)}
                    </h3>
                    {data.summary.revenue_growth_pct !== null && (
                      <p
                        className={`text-xs font-semibold font-mono tabular-nums mt-1 flex items-center gap-1 ${
                          data.summary.revenue_growth_pct >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-500'
                        }`}
                      >
                        {data.summary.revenue_growth_pct >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {data.summary.revenue_growth_pct >= 0 ? '+' : ''}
                        {data.summary.revenue_growth_pct}% vs mês anterior
                      </p>
                    )}
                  </div>
                </div>

                {/* Orders & Items */}
                <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-3 shadow-xs">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium">
                      Pedidos & Unidades
                    </span>
                    <Layers className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div>
                    <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                      {data.summary.total_orders.toLocaleString('pt-BR')}
                    </h3>
                    <p className="text-xs text-muted-foreground tabular-nums mt-1">
                      {data.summary.total_items.toLocaleString('pt-BR')} itens enviados • Ticket médio{' '}
                      <strong className="text-foreground">
                        {formatBrl(data.summary.avg_ticket)}
                      </strong>
                    </p>
                  </div>
                </div>

                {/* Goal Achievement Card */}
                <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-3 shadow-xs">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="text-xs font-medium">
                      Meta Mensal
                    </span>
                    <Target className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div>
                    {data.summary.target_revenue ? (
                      <>
                        <div className="flex items-baseline justify-between">
                          <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                            {data.summary.target_achievement_pct}%
                          </h3>
                          <span className="text-xs text-muted-foreground font-mono tabular-nums">
                            de {formatBrl(data.summary.target_revenue)}
                          </span>
                        </div>
                        <div className="w-full bg-zinc-200/80 dark:bg-zinc-800 h-2 rounded-full overflow-hidden mt-2">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              (data.summary.target_achievement_pct || 0) >= 100
                                ? 'bg-emerald-500'
                                : 'bg-indigo-500'
                            }`}
                            style={{
                              width: `${Math.min(data.summary.target_achievement_pct || 0, 100)}%`,
                            }}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <h3 className="text-lg font-semibold text-muted-foreground">
                          Sem meta definida
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          Defina suas metas mensais em Vendas &gt; Metas para acompanhar o atingimento.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Best Day Trophy Banner */}
              {data.summary.best_day && (
                <div className="p-4 rounded-xl bg-amber-500/10 dark:bg-amber-950/30 border border-amber-500/20 flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                      <Trophy className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 font-semibold block">
                        O Dia de Ouro do Mês
                      </span>
                      <p className="text-sm sm:text-base font-semibold text-foreground">
                        {data.summary.best_day.weekday}, {data.summary.best_day.day_of_month} de{' '}
                        {data.period.month_name.split(' ')[0]}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-foreground">
                      {formatBrl(data.summary.best_day.revenue)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {data.summary.best_day.orders_count} pedidos em 24h
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SLIDE 1: O RITMO DO NEGÓCIO (HEATMAP) */}
          {currentSlide === 1 && (
            <div className="animate-fadeIn w-full">
              <SalesHeatmap data={data.heatmap} />
            </div>
          )}

          {/* SLIDE 2: O PÓDIO DOS PRODUTOS */}
          {currentSlide === 2 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Catálogo & Performance
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  O Pódio dos SKUs do Mês
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Os produtos que puxaram o faturamento, o volume e a margem líquida real.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.podium.map((item, idx) => (
                  <div
                    key={idx}
                    className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex items-start gap-4 shadow-xs"
                  >
                    <div
                      className={`p-3 rounded-xl shrink-0 ${
                        idx === 0
                          ? 'bg-amber-500/20 text-amber-500'
                          : idx === 1
                            ? 'bg-blue-500/20 text-blue-500'
                            : idx === 2
                              ? 'bg-emerald-500/20 text-emerald-500'
                              : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {idx === 0 && <Trophy className="w-6 h-6" />}
                      {idx === 1 && <ShoppingBag className="w-6 h-6" />}
                      {idx === 2 && <Award className="w-6 h-6" />}
                      {idx === 3 && <Flame className="w-6 h-6" />}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <span className="text-[11px] font-mono text-muted-foreground font-medium block">
                        {item.metric_label}
                      </span>
                      <h4 className="text-sm font-semibold text-foreground truncate" title={item.name}>
                        {item.name}
                      </h4>
                      <p className="text-xs font-mono text-muted-foreground">
                        SKU: {item.sku}
                      </p>
                      <div className="pt-2">
                        <span className="text-lg font-semibold font-mono tabular-nums text-foreground">
                          {item.metric_value}
                        </span>
                        {item.secondary_info && (
                          <span className="text-xs text-muted-foreground block mt-0.5">
                            {item.secondary_info}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 3: A BATALHA DE CANAIS */}
          {currentSlide === 3 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Distribuição Multicanal
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  Batalha dos Marketplaces
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Onde seus clientes compraram mais e qual canal teve o maior ticket médio.
                </p>
              </div>

              <div className="flex flex-col gap-3">
                {data.channels.map((ch, idx) => (
                  <div
                    key={idx}
                    className="card-surface-elevated p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center justify-between sm:justify-start gap-3">
                        <span className="font-semibold text-sm text-foreground">
                          {ch.channel}
                        </span>
                        <Badge variant="indigo" size="xs" className="font-mono tabular-nums">
                          {ch.share_pct}% do total
                        </Badge>
                      </div>
                      <div className="w-full bg-zinc-200/80 dark:bg-zinc-800 h-2 rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-indigo-500 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(ch.share_pct, 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6 text-right shrink-0">
                      <div>
                        <span className="text-[11px] text-muted-foreground block">
                          Receita
                        </span>
                        <span className="text-sm sm:text-base font-semibold font-mono tabular-nums text-foreground">
                          {formatBrl(ch.revenue)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-muted-foreground block">
                          Pedidos
                        </span>
                        <span className="text-sm sm:text-base font-semibold font-mono tabular-nums text-foreground">
                          {ch.orders_count}
                        </span>
                      </div>
                      <div className="hidden sm:block">
                        <span className="text-[11px] text-muted-foreground block">
                          Ticket Médio
                        </span>
                        <span className="text-sm font-medium font-mono tabular-nums text-muted-foreground">
                          {formatBrl(ch.avg_ticket)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 4: RAIO-X DO BRASIL */}
          {currentSlide === 4 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Alcance Territorial
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  Para onde o Brasil comprou de você?
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Concentração regional de pedidos, custo de frete absorvido e DIFAL acumulado.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Top States List */}
                <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-indigo-500" /> Top Estados Compradores
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {data.geography.states_count} estados atendidos
                    </span>
                  </div>

                  <div className="space-y-3 pt-2">
                    {data.geography.top_states.map((st, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-center font-mono text-[10px] font-semibold">
                            {st.uf}
                          </span>
                          {st.name}
                        </span>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="text-muted-foreground">
                            {st.orders_count} pedidos
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatBrl(st.revenue)} ({st.share_pct}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Logistics & Tax Side Card */}
                <div className="flex flex-col gap-4">
                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      Frete Total Declarado
                    </span>
                    <h3 className="text-2xl font-semibold font-mono tabular-nums text-foreground">
                      {formatBrl(data.geography.total_freight)}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Custo logístico acumulado nas notas e pedidos do período.
                    </p>
                  </div>

                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      DIFAL Interestadual
                    </span>
                    <h3 className="text-2xl font-semibold font-mono tabular-nums text-foreground">
                      {formatBrl(data.geography.total_difal)}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Diferencial de Alíquota recolhido para os estados de destino.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 5: O MOTOR DE TRÁFEGO & ADS */}
          {currentSlide === 5 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Mídia & Atração
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  O Motor de Tráfego & Ads
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Eficiência do orçamento investido em campanhas de marketplace e publicidade.
                </p>
              </div>

              {data.ads.has_ads_data ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      Investimento em Ads
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                      {formatBrl(data.ads.total_spend)}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Orçamento alocado no mês
                    </p>
                  </div>

                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      ROAS Consolidado
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {data.ads.roas}x
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Retorno em vendas brutas sobre investimento
                    </p>
                  </div>

                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      ACOS Médio
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                      {data.ads.acos_pct}%
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Custo de publicidade sobre a receita gerada
                    </p>
                  </div>
                </div>
              ) : (
                <div className="card-surface-elevated p-8 rounded-xl border border-dashed border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] text-center space-y-3">
                  <Megaphone className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                  <h4 className="text-base font-semibold text-foreground">
                    Sem dados consolidados de Ads neste mês
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Conecte a planilha de Ads ou a sincronização de campanhas para visualizar o ROAS e o impacto de cada real investido.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SLIDE 6: PÓS-VENDA & REEMBOLSOS */}
          {currentSlide === 6 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Qualidade & Retenção
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  Pós-Venda & Saúde da Operação
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Acompanhamento de trocas, devoluções e estornos para blindar o caixa.
                </p>
              </div>

              {data.post_sales.has_refund_data ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      Taxa de Devolução
                    </span>
                    <h3
                      className={`text-2xl sm:text-3xl font-semibold font-mono tabular-nums ${
                        data.post_sales.refund_rate_pct <= 2.5
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-500'
                      }`}
                    >
                      {data.post_sales.refund_rate_pct}%
                    </h3>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {data.post_sales.total_refunds_count} devoluções registradas
                    </p>
                  </div>

                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      Valor Reembolsado
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                      {formatBrl(data.post_sales.total_refunds_value)}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Estornado ou creditado ao cliente
                    </p>
                  </div>

                  <div className="card-surface-elevated p-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2 shadow-xs">
                    <span className="text-xs font-medium text-muted-foreground">
                      Principal Causa
                    </span>
                    <h3 className="text-lg sm:text-xl font-semibold text-foreground">
                      {data.post_sales.top_reason || 'Outros'}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Motivo com maior frequência
                    </p>
                  </div>
                </div>
              ) : (
                <div className="card-surface-elevated p-8 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] text-center space-y-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <h4 className="text-base font-semibold text-foreground">
                    Zero devoluções críticas registradas
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Nenhum reembolso ou cancelamento de pós-venda pendente no módulo neste mês. Operação saudável!
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SLIDE 7: O VEREDITO DO MÊS */}
          {currentSlide === 7 && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              <div className="text-center space-y-1">
                <Badge variant="indigo" size="xs" className="font-mono">
                  Fechamento & Direcionamento
                </Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  O Veredito do Mês
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Score de saúde operacional e as 3 prioridades para o próximo mês.
                </p>
              </div>

              {/* Score Header */}
              <div className="p-6 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                <div className="space-y-1">
                  <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    Score de Saúde Pareto
                  </span>
                  <h3 className="text-xl sm:text-2xl font-semibold text-foreground">
                    {data.verdict.score_label}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Índice calculado com base no atingimento de metas, margem, pós-venda e consistência.
                  </p>
                </div>

                <div className="w-20 h-20 rounded-full border-4 border-indigo-500 flex items-center justify-center bg-white dark:bg-[#131316] shadow-md shrink-0">
                  <span className="text-2xl font-bold font-mono tabular-nums text-foreground">
                    {data.verdict.operational_score}
                  </span>
                </div>
              </div>

              {/* 3 Actionable Recommendations */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground">
                  3 Prioridades para o Próximo Mês
                </h4>
                {data.verdict.recommendations.map((rec, i) => (
                  <div
                    key={i}
                    className="card-surface-elevated p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex items-start gap-3 text-xs leading-relaxed"
                  >
                    <span className="w-5 h-5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-semibold font-mono flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-foreground font-medium">{rec}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Navigation Controls */}
      <div className="p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 backdrop-blur-sm flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={prevSlide}
          disabled={currentSlide === 0}
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Anterior</span>
        </Button>

        <span className="text-xs font-mono text-muted-foreground">
          Use as setas <kbd className="px-1 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-xs border border-zinc-200 dark:border-zinc-700 text-[10px]">←</kbd>{' '}
          <kbd className="px-1 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-xs border border-zinc-200 dark:border-zinc-700 text-[10px]">→</kbd> para navegar
        </span>

        <Button
          type="button"
          size="sm"
          onClick={nextSlide}
        >
          <span>{currentSlide === TOTAL_SLIDES - 1 ? 'Reiniciar' : 'Próximo'}</span>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
