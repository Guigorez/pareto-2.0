import React, { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Bot,
  Loader2,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CheckCircle2,
  Zap,
  CalendarIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import api from '@/services/api'
import { toast } from 'sonner'

// ─── Types ──────────────────────────────────────────────────────────────────

interface ProductInsight {
  produto: string
  leitura: string
  acao_sugerida: string
}

interface GuilherminaReport {
  status_conta: 'Critico' | 'Atencao' | 'Positivo' | 'Neutro'
  analise_global: string
  analise_individual: ProductInsight[]
}

// ─── Status Config ──────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  Critico: {
    label: 'Crítico',
    badge: 'bg-rose-100 text-rose-700',
    barColor: 'bg-rose-500',
    iconBg: 'bg-rose-100 text-rose-600',
    icon: <AlertTriangle className="h-4 w-4" />,
  },
  Atencao: {
    label: 'Atenção',
    badge: 'bg-amber-100 text-amber-700',
    barColor: 'bg-amber-500',
    iconBg: 'bg-amber-100 text-amber-600',
    icon: <TrendingDown className="h-4 w-4" />,
  },
  Positivo: {
    label: 'Positivo',
    badge: 'bg-emerald-100 text-emerald-700',
    barColor: 'bg-emerald-500',
    iconBg: 'bg-emerald-100 text-emerald-600',
    icon: <TrendingUp className="h-4 w-4" />,
  },
  Neutro: {
    label: 'Neutro',
    badge: 'bg-slate-100 text-slate-600',
    barColor: 'bg-slate-400',
    iconBg: 'bg-slate-100 text-slate-500',
    icon: <Minus className="h-4 w-4" />,
  },
}

// ─── Component ──────────────────────────────────────────────────────────────

export function GuilherminaInsights() {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date())
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [report, setReport] = useState<GuilherminaReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runAnalysis = async () => {
    setLoading(true)
    setError(null)
    setReport(null)

    // Formata para YYYY-MM-DD sem shift de timezone
    const yyyy = selectedDate.getFullYear()
    const mm = String(selectedDate.getMonth() + 1).padStart(2, '0')
    const dd = String(selectedDate.getDate()).padStart(2, '0')
    const targetDate = `${yyyy}-${mm}-${dd}`

    try {
      const res = await api.post('/sales/ads_agent/run', { date: targetDate })
      const data = res.data
      const rawReport: string = data.report ?? data.response ?? data

      let parsed: GuilherminaReport
      if (typeof rawReport === 'string') {
        const cleaned = rawReport.replace(/```json|```/g, '').trim()
        parsed = JSON.parse(cleaned)
      } else {
        parsed = rawReport as GuilherminaReport
      }

      setReport(parsed)
    } catch (err: any) {
      setError(err.message || 'Falha na comunicação com a Guilhermina.')
    } finally {
      setLoading(false)
    }
  }

  const statusConfig = report ? (STATUS_CONFIG[report.status_conta] ?? STATUS_CONFIG.Neutro) : null

  return (
    <div className="space-y-6">
      {/* ── HEADER ── */}
      <div className="flex items-start justify-between bg-slate-900 rounded-2xl p-6 text-white shadow-lg overflow-hidden relative">
        <div className="absolute top-0 right-0 opacity-[0.07] pointer-events-none translate-x-1/4 -translate-y-1/4">
          <Bot size={260} />
        </div>

        {/* Left: identity */}
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="bg-emerald-500/20 p-2 rounded-lg border border-emerald-500/30">
              <Bot className="h-6 w-6 text-emerald-400" />
            </div>
            <h2 className="text-2xl font-black tracking-tight text-slate-50">Guilhermina Megatron</h2>
            <Badge
              variant="outline"
              className="text-emerald-400 border-emerald-400/50 uppercase tracking-widest text-[10px] font-bold"
            >
              Analista de Tráfego Pago
            </Badge>
          </div>
          <p className="text-slate-400 text-sm leading-relaxed">
            Implacável. Fria. Orientada a resultado. Cruzamento de ACOS, TACOS e ROAS por produto — sem emoção, só corte ou escala.
          </p>
        </div>

        {/* Right: date picker + run button */}
        <div className="relative z-10 flex flex-col items-end gap-3">
          {/* Date Picker */}
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                disabled={loading}
                className="bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white font-mono text-sm gap-2 min-w-[170px] justify-start"
              >
                <CalendarIcon className="h-4 w-4 text-slate-400 shrink-0" />
                {format(selectedDate, "dd 'de' MMMM", { locale: ptBR })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(d) => {
                  if (d) {
                    setSelectedDate(d)
                    setCalendarOpen(false)
                  }
                }}
                disabled={{ after: new Date() }}
                initialFocus
                locale={ptBR}
              />
            </PopoverContent>
          </Popover>

          <div className="flex items-center gap-2 w-full mt-1">
            {/* Run Button */}
            <Button
              onClick={runAnalysis}
              disabled={loading}
              className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-4 py-2 rounded-xl gap-2 shadow-md disabled:opacity-60 transition-all text-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analisando
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4" />
                  Rodar Análise
                </>
              )}
            </Button>

            {/* Telegram Button */}
            <Button
              onClick={async () => {
                const toastId = toast.loading('Enviando para o Telegram...')
                try {
                  const yyyy = selectedDate.getFullYear()
                  const mm = String(selectedDate.getMonth() + 1).padStart(2, '0')
                  const dd = String(selectedDate.getDate()).padStart(2, '0')
                  const targetDate = `${yyyy}-${mm}-${dd}`
                  await api.post('/sales/ads_agent/dispatch', null, { params: { target_date: targetDate } })
                  toast.success('Relatório enviado para o Telegram!', { id: toastId })
                } catch (err: any) {
                  toast.error(err.response?.data?.detail || 'Erro ao enviar para o Telegram.', { id: toastId })
                }
              }}
              disabled={loading}
              variant="outline"
              className="bg-[#229ED9] hover:bg-[#1CA0DE] border-transparent text-white font-bold px-3 py-2 rounded-xl shadow-md disabled:opacity-60 transition-all flex-shrink-0"
              title="Enviar para o Telegram"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.19-.08-.05-.19-.02-.27 0l-3.21 2.02c-.55.35-1.05.52-1.52.51-.52-.01-1.52-.29-2.26-.54-.61-.21-1.09-.32-1.05-.67.02-.18.27-.37.75-.58 2.93-1.27 4.88-2.11 5.86-2.52 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.11.1.08.13.19.14.28-.01.07.01.21 0 .25z"/>
              </svg>
            </Button>
          </div>
        </div>
      </div>

      {/* ── ERROR ── */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-5 py-4 text-rose-700 text-sm font-medium flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* ── LOADING SKELETON ── */}
      {loading && (
        <div className="space-y-4">
          <Card className="overflow-hidden border-slate-200">
            <div className="h-1.5 w-full bg-slate-200 animate-pulse" />
            <CardContent className="p-5 space-y-3">
              <div className="h-3 bg-slate-100 rounded animate-pulse w-1/4" />
              <div className="h-3 bg-slate-100 rounded animate-pulse w-full" />
              <div className="h-3 bg-slate-100 rounded animate-pulse w-5/6" />
            </CardContent>
          </Card>
          <Card className="overflow-hidden border-slate-200">
            <div className="h-1.5 w-full bg-slate-200 animate-pulse" />
            <CardContent className="p-0">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex gap-4 px-5 py-4 border-b border-slate-50 last:border-0">
                  <div className="h-3 bg-slate-100 rounded animate-pulse w-[160px] shrink-0" />
                  <div className="h-3 bg-slate-100 rounded animate-pulse flex-1" />
                  <div className="h-3 bg-slate-100 rounded animate-pulse w-[240px] shrink-0" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── REPORT ── */}
      {report && statusConfig && (
        <div className="space-y-5">
          {/* Global Status Card */}
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <div className={cn('h-1.5 w-full', statusConfig.barColor)} />
            <CardContent className="p-5 flex items-start gap-4">
              <div className={cn('mt-0.5 flex items-center justify-center rounded-lg p-2 shrink-0', statusConfig.iconBg)}>
                {statusConfig.icon}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Status Geral da Conta
                  </span>
                  <Badge className={cn('uppercase tracking-widest text-[10px] font-bold', statusConfig.badge)}>
                    {statusConfig.label}
                  </Badge>
                  <span className="text-[10px] text-slate-400 font-mono ml-auto">
                    {format(selectedDate, "dd/MM/yyyy")}
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{report.analise_global}</p>
              </div>
            </CardContent>
          </Card>

          {/* Product Table */}
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <div className="bg-slate-50 border-b border-slate-100 px-5 py-3 flex items-center gap-2">
              <Bot className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-black uppercase tracking-widest text-slate-700">
                Análise Individual por Produto
              </span>
              <span className="ml-auto text-[10px] text-slate-400 font-mono">
                {report.analise_individual.length} produto{report.analise_individual.length !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50">
                    <th className="text-left text-[10px] font-bold uppercase tracking-widest text-slate-400 px-5 py-3 w-[180px]">
                      Produto
                    </th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-widest text-slate-400 px-5 py-3">
                      Leitura
                    </th>
                    <th className="text-left text-[10px] font-bold uppercase tracking-widest text-slate-400 px-5 py-3 w-[300px]">
                      Ação sugerida
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {report.analise_individual.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                      {/* Produto */}
                      <td className="px-5 py-4 align-top">
                        <span className="font-semibold text-slate-900 text-[13px] leading-snug">
                          {item.produto}
                        </span>
                      </td>

                      {/* Leitura */}
                      <td className="px-5 py-4 align-top">
                        <p className="text-slate-600 text-[13px] leading-relaxed">{item.leitura}</p>
                      </td>

                      {/* Ação Sugerida */}
                      <td className="px-5 py-4 align-top">
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                          <p className="text-slate-700 text-[13px] leading-relaxed">{item.acao_sugerida}</p>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ── EMPTY STATE ── */}
      {!report && !loading && !error && (
        <div className="text-center py-20 text-slate-400">
          <Bot className="h-12 w-12 mx-auto mb-4 opacity-25" />
          <p className="text-sm font-semibold text-slate-500">Selecione uma data e clique em "Rodar Análise".</p>
          <p className="text-xs mt-1 opacity-70">A análise leva cerca de 30 segundos.</p>
        </div>
      )}
    </div>
  )
}
