'use client'

import React, { useState } from 'react'
import { Activity, Clock, Lightbulb, Moon, SunMedium, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { HeatmapData, HeatmapCell } from '@/types/retrospective'

interface SalesHeatmapProps {
  data: HeatmapData
  compact?: boolean
}

export function SalesHeatmap({ data, compact = false }: SalesHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null)

  const weekdaysShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  const hoursLabels = Array.from({ length: 24 }, (_, i) => `${i}h`)

  // GitHub-style contribution intensity colors
  const getIntensityClass = (level: number) => {
    switch (level) {
      case 4:
        return 'bg-emerald-500 dark:bg-emerald-400 border-emerald-600 dark:border-emerald-300 shadow-xs ring-1 ring-emerald-400/40'
      case 3:
        return 'bg-emerald-400/80 dark:bg-emerald-600/90 border-emerald-500/50'
      case 2:
        return 'bg-emerald-300/70 dark:bg-emerald-800/80 border-emerald-400/30'
      case 1:
        return 'bg-emerald-100 dark:bg-emerald-950/80 border-emerald-300/20'
      case 0:
      default:
        return 'bg-muted/40 dark:bg-zinc-900/60 border-border/20'
    }
  }

  const formatBrl = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val)
  }

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Header / Intro */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-semibold text-foreground flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-500" />
              Ritmo de Vendas por Horário (GitHub-Style)
            </h3>
            <Badge variant="emerald" size="xs" className="font-mono">
              7 dias × 24 horas
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Densidade e concentração de pedidos ao longo do mês para calibrar Ads e SAC.
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground self-start sm:self-auto">
          <span className="text-[11px] font-medium mr-1">Menos</span>
          <div className="w-3.5 h-3.5 rounded-xs bg-muted/40 dark:bg-zinc-900/60 border border-border/30" />
          <div className="w-3.5 h-3.5 rounded-xs bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300/20" />
          <div className="w-3.5 h-3.5 rounded-xs bg-emerald-300/70 dark:bg-emerald-800/80 border border-emerald-400/30" />
          <div className="w-3.5 h-3.5 rounded-xs bg-emerald-400/80 dark:bg-emerald-600/90 border border-emerald-500/50" />
          <div className="w-3.5 h-3.5 rounded-xs bg-emerald-500 dark:bg-emerald-400 border border-emerald-600" />
          <span className="text-[11px] font-medium ml-1">Mais pedidos</span>
        </div>
      </div>

      {/* Heatmap Grid Container */}
      <div className="relative overflow-x-auto pb-2 -mx-2 px-2 scrollbar-thin">
        <div className="min-w-[680px] flex flex-col gap-1.5 select-none">
          {/* Hours Top Header */}
          <div className="flex items-center pl-10 text-[10px] font-mono text-muted-foreground">
            {hoursLabels.map((h, i) => (
              <div
                key={i}
                className="flex-1 text-center"
                title={`${h} às ${(i + 1) % 24}h`}
              >
                {i % 2 === 0 ? h : '·'}
              </div>
            ))}
          </div>

          {/* Matrix Rows (7 days) */}
          {data.matrix.map((row, wIdx) => (
            <div key={wIdx} className="flex items-center gap-1.5">
              {/* Day Label */}
              <div className="w-8 text-[11px] font-mono font-medium text-muted-foreground shrink-0 text-right pr-1">
                {weekdaysShort[wIdx]}
              </div>

              {/* 24 Hour Slots */}
              <div className="flex-1 grid grid-cols-24 gap-1 sm:gap-1.5">
                {row.map((cell) => {
                  const isHovered =
                    hoveredCell?.weekday === cell.weekday &&
                    hoveredCell?.hour === cell.hour

                  return (
                    <div
                      key={cell.hour}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      className={`
                        aspect-square rounded-xs sm:rounded-sm transition-all duration-150 cursor-pointer
                        border ${getIntensityClass(cell.intensity_level)}
                        ${isHovered ? 'scale-125 z-10 shadow-md ring-2 ring-primary' : 'hover:scale-110'}
                      `}
                    />
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Floating or Embedded Tooltip Display */}
      <div className="card-surface-elevated min-h-[46px] rounded-xl bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 p-2.5 flex items-center justify-between flex-wrap gap-2 text-xs">
        {hoveredCell ? (
          <div className="flex items-center gap-3">
            <span className="font-semibold text-foreground flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              {hoveredCell.weekday_name} — {hoveredCell.hour_label}
            </span>
            <span className="text-muted-foreground">•</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {hoveredCell.orders_count}{' '}
              {hoveredCell.orders_count === 1 ? 'pedido' : 'pedidos'}
            </span>
            <span className="text-muted-foreground">•</span>
            <span className="text-foreground font-mono tabular-nums">
              {formatBrl(hoveredCell.revenue)}
            </span>
          </div>
        ) : (
          <div className="text-muted-foreground flex items-center gap-1.5 italic">
            <Activity className="w-3.5 h-3.5 text-emerald-500" />
            Passe o mouse sobre os blocos para inspecionar os pedidos e faturamento de cada horário.
          </div>
        )}

        {data.peak_slot && (
          <div className="text-[11px] text-muted-foreground font-medium tabular-nums">
            Pico recorde:{' '}
            <strong className="text-foreground">
              {data.peak_slot.weekday_name} às {data.peak_slot.hour}h
            </strong>{' '}
            ({data.peak_slot.orders} vendas)
          </div>
        )}
      </div>

      {/* Summary Stat Cards & Actionable Insight */}
      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {/* Peak Slot Card */}
          <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Horário de Ouro</span>
              <TrendingUp className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <p className="text-lg font-semibold font-mono tabular-nums text-foreground">
                {data.peak_slot
                  ? `${data.peak_slot.weekday_name.split('-')[0]}, ${data.peak_slot.hour}h`
                  : 'N/A'}
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                {data.peak_slot
                  ? `${data.peak_slot.orders} pedidos acumulados no slot`
                  : 'Sem dados suficientes'}
              </p>
            </div>
          </div>

          {/* Night Sales Card */}
          <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Vendas Noturnas</span>
              <Moon className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <p className="text-lg font-semibold font-mono tabular-nums text-foreground">
                {data.night_orders_pct}%
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Pedidos realizados entre 18h e 06h
              </p>
            </div>
          </div>

          {/* Weekend Sales Card */}
          <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Fim de Semana</span>
              <SunMedium className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <p className="text-lg font-semibold font-mono tabular-nums text-foreground">
                {data.weekend_orders_pct}%
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Sábados e domingos somados
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Dayparting Insight Banner */}
      {data.dayparting_insight && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 dark:bg-emerald-950/30 border border-emerald-500/20 flex items-start gap-3">
          <Lightbulb className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-foreground">
            <strong className="text-emerald-600 dark:text-emerald-400 font-semibold block mb-0.5">
              Recomendação de Dayparting para Tráfego & Atendimento
            </strong>
            {data.dayparting_insight}
          </div>
        </div>
      )}
    </div>
  )
}
