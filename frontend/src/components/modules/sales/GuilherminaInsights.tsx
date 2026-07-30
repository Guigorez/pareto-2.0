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
  Download,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import api from '@/services/api'
import { toast } from 'sonner'

// ─── Types ──────────────────────────────────────────────────────────────────

interface ProductInsight {
  produto: string
  status?: 'Critico' | 'Atencao' | 'Positivo' | 'Neutro'
  leitura: string
  comparacao_dia_anterior?: string
  acao_sugerida: string
  acao_marketing?: string
  metricas?: {
    investimento?: string | number
    total_pedidos?: string | number
    ads_pedidos?: string | number
    carrinho?: string | number
    taxa_conversao_carrinho?: string | number
    acos?: string | number
    tacos?: string | number
    ctr?: string | number
    margem?: string | number
  }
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
    badge: 'bg-rose-100 text-rose-700 border-rose-200',
    barColor: 'bg-gradient-to-r from-rose-50 to-white',
    borderColor: 'border-rose-200',
    iconBg: 'bg-rose-100 border-rose-200',
    iconColor: 'text-rose-600',
    textColor: 'text-rose-700',
    icon: <AlertTriangle className="h-7 w-7 text-rose-600" />,
  },
  Atencao: {
    label: 'Atenção',
    badge: 'bg-amber-100 text-amber-700 border-amber-200',
    barColor: 'bg-gradient-to-r from-amber-50 to-white',
    borderColor: 'border-amber-200',
    iconBg: 'bg-amber-100 border-amber-200',
    iconColor: 'text-amber-600',
    textColor: 'text-amber-700',
    icon: <TrendingDown className="h-7 w-7 text-amber-600" />,
  },
  Positivo: {
    label: 'Positivo',
    badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    barColor: 'bg-gradient-to-r from-emerald-50 to-white',
    borderColor: 'border-emerald-200',
    iconBg: 'bg-emerald-100 border-emerald-200',
    iconColor: 'text-emerald-600',
    textColor: 'text-emerald-700',
    icon: <TrendingUp className="h-7 w-7 text-emerald-600" />,
  },
  Neutro: {
    label: 'Neutro',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    barColor: 'bg-gradient-to-r from-slate-50 to-white',
    borderColor: 'border-slate-200',
    iconBg: 'bg-slate-100 border-slate-200',
    iconColor: 'text-slate-500',
    textColor: 'text-slate-700',
    icon: <Minus className="h-7 w-7 text-slate-500" />,
  },
}

// ─── Component ──────────────────────────────────────────────────────────────

const ACTION_STYLE = {
  Critico: { bg: "bg-rose-50/50 border-rose-100/50", label: "text-rose-700/60", text: "text-rose-800" },
  Atencao: { bg: "bg-amber-50/50 border-amber-100/50", label: "text-amber-700/60", text: "text-amber-800" },
  Positivo: { bg: "bg-emerald-50/50 border-emerald-100/50", label: "text-emerald-700/60", text: "text-emerald-800" },
  Neutro: { bg: "bg-slate-50/50 border-slate-100/50", label: "text-slate-700/60", text: "text-slate-800" }
}

const MetricPill = ({ label, value }: { label: string, value: string | number }) => (
    <div className="flex flex-col">
        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-0.5">{label}</span>
        <span className="text-sm font-mono font-medium text-slate-900">{value}</span>
    </div>
)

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
    } catch (err) {
      console.error(err)
      setError('Falha ao processar dados da Guilhermina. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const exportPDF = async () => {
    const element = document.getElementById('guilhermina-report-container')
    if (!element) {
      toast.error('Nenhum relatório gerado para exportar.')
      return
    }

    const toastId = toast.loading('Gerando PDF...')
    
    try {
      const htmlToImage = await import('html-to-image')
      const { jsPDF } = await import('jspdf/dist/jspdf.es.min.js' as any)
      
      const imgData = await htmlToImage.toPng(element, { 
        quality: 1, 
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      })
      
      // Calculate aspect ratio to fit the PDF
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [element.offsetWidth * 2, element.offsetHeight * 2]
      })
      
      pdf.addImage(imgData, 'PNG', 0, 0, element.offsetWidth * 2, element.offsetHeight * 2)
      pdf.save(`Guilhermina_Analise_${format(selectedDate, 'dd-MM-yyyy')}.pdf`)
      
      toast.success('PDF baixado com sucesso!', { id: toastId })
    } catch (err) {
      console.error(err)
      toast.error('Erro ao gerar PDF', { id: toastId })
    }
  }

  const statusConfig = report ? (STATUS_CONFIG[report.status_conta] ?? STATUS_CONFIG.Neutro) : null

  return (
    <div className="space-y-4 font-sans animate-in fade-in duration-700">
      
      {/* ── HEADER ── */}
      <div className="flex flex-col md:flex-row items-center justify-between bg-white border border-slate-200 px-5 py-4 rounded-xl shadow-sm gap-4">
        <div className="flex items-center gap-3">
           <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
             <Bot className="w-5 h-5 text-emerald-600" />
           </div>
           <div>
             <h2 className="text-slate-900 font-bold text-lg tracking-tight">Guilhermina.AI</h2>
             <span className="text-slate-500 text-[10px] uppercase tracking-wider">Analista de Tráfego</span>
           </div>
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          {/* Date Picker (Inline Custom) */}
          <div className="relative">
            <Button
              variant="outline"
              onClick={() => setCalendarOpen(!calendarOpen)}
              disabled={loading}
              className="w-full sm:w-auto bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 font-mono text-sm gap-2"
            >
              <CalendarIcon className="h-4 w-4 shrink-0" />
              {format(selectedDate, "dd 'de' MMM", { locale: ptBR })}
            </Button>
            
            {calendarOpen && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setCalendarOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 z-50 bg-white rounded-md border shadow-md animate-in fade-in zoom-in-95 duration-200">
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
                </div>
              </>
            )}
          </div>

          {/* Run Button */}
          <Button
            onClick={runAnalysis}
            disabled={loading}
            className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 rounded-lg gap-2 shadow-sm transition-all"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
            Executar Análise
          </Button>

          {/* WhatsApp Button */}
          <Button
            onClick={async () => {
              const toastId = toast.loading('Enviando para o WhatsApp...')
              try {
                const yyyy = selectedDate.getFullYear()
                const mm = String(selectedDate.getMonth() + 1).padStart(2, '0')
                const dd = String(selectedDate.getDate()).padStart(2, '0')
                const targetDate = `${yyyy}-${mm}-${dd}`
                await api.post('/sales/ads_agent/dispatch', { target_date: targetDate })
                toast.success('Relatório enviado para o WhatsApp!', { id: toastId })
              } catch (err) {
                const axiosError = err as { response?: { data?: { detail?: string } } }
                toast.error(axiosError.response?.data?.detail || 'Erro ao enviar para o WhatsApp.', { id: toastId })
              }
            }}
            disabled={loading}
            variant="outline"
            className="bg-[#25D366] hover:bg-[#128C7E] border-transparent text-white px-3 py-2 rounded-lg shadow-sm disabled:opacity-60 transition-all flex-shrink-0"
            title="Enviar para o WhatsApp"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
            </svg>
          </Button>

          {/* Download PDF Button */}
          {report && (
            <Button
              onClick={exportPDF}
              variant="outline"
              className="border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 px-3 py-2 rounded-lg shadow-sm transition-all flex-shrink-0"
              title="Baixar em PDF"
            >
              <Download className="h-5 w-5" />
            </Button>
          )}
        </div>
      </div>

      {/* ── ERROR ── */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-5 py-4 text-rose-700 text-sm font-medium flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {/* ── LOADING SKELETON ── */}
      {loading && (
        <div className="flex flex-col gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 h-[100px] flex items-center shadow-sm">
             <div className="w-14 h-14 bg-slate-100 rounded-full animate-pulse mr-4" />
             <div className="space-y-2 flex-1">
               <div className="h-4 bg-slate-100 rounded animate-pulse w-[150px]" />
               <div className="h-3 bg-slate-100 rounded animate-pulse w-full max-w-[500px]" />
             </div>
          </div>
          {[1, 2, 3].map(i => (
             <div key={i} className="bg-white border border-slate-200 rounded-2xl p-6 h-[250px] shadow-sm flex flex-col justify-between">
                <div>
                  <div className="h-4 bg-slate-100 rounded animate-pulse w-[80%] mb-4" />
                  <div className="flex gap-2 mb-6">
                     <div className="h-6 w-16 bg-slate-100 rounded animate-pulse" />
                     <div className="h-6 w-16 bg-slate-100 rounded animate-pulse" />
                  </div>
                </div>
                <div className="space-y-3">
                   <div className="h-2.5 bg-slate-100 rounded animate-pulse w-full" />
                   <div className="h-2.5 bg-slate-100 rounded animate-pulse w-[90%]" />
                </div>
             </div>
          ))}
        </div>
      )}

      {/* ── REPORT GRID (Bento Box B) ── */}
      {report && statusConfig && (
        <div id="guilhermina-report-container" className="flex flex-col gap-4 bg-[#FAFAFA] p-2 -m-2 rounded-xl">
          
          {/* Banner Horizontal Status (col-span-full) */}
          <div className={cn(
            "border rounded-2xl p-6 flex flex-col sm:flex-row items-center gap-6 shadow-sm transition-all",
            statusConfig.barColor,
            statusConfig.borderColor
          )}>
             <div className={cn(
               "w-14 h-14 rounded-full flex items-center justify-center shrink-0 border shadow-sm",
               statusConfig.iconBg
             )}>
               {statusConfig.icon}
             </div>
             <div className="text-center sm:text-left">
               <div className="flex flex-col sm:flex-row items-center gap-3 mb-1">
                 <h3 className={cn("text-lg font-bold tracking-tight", statusConfig.textColor)}>
                   {STATUS_CONFIG[report.status_conta]?.label || 'Análise Concluída'}
                 </h3>
                 <span className={cn(
                   "text-[10px] px-2 py-0.5 rounded-full border font-bold uppercase",
                   statusConfig.badge
                 )}>
                   ALERTA DE SISTEMA
                 </span>
               </div>
               <p className="text-slate-700 text-sm leading-relaxed max-w-4xl">
                 {report.analise_global}
               </p>
             </div>
          </div>

          {/* Produtos Grid */}
          {report.analise_individual.map((item, idx) => {
            const pStatus = item.status && STATUS_CONFIG[item.status] ? STATUS_CONFIG[item.status] : STATUS_CONFIG.Neutro;
            
            return (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="p-6 md:p-8 flex flex-col lg:flex-row gap-8 lg:items-start">
                  
                  <div className="lg:w-1/3">
                    <div className="flex justify-between items-start mb-4 gap-4">
                       <h3 className="text-lg font-bold text-slate-900 leading-snug">{item.produto}</h3>
                       <div className={cn("w-6 h-6 rounded-full flex items-center justify-center shrink-0 border", pStatus.iconBg)}>
                          {React.cloneElement(pStatus.icon as React.ReactElement<any>, { className: cn("w-3.5 h-3.5", pStatus.iconColor) })}
                       </div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-y-4 gap-x-2">
                        <MetricPill label="Invest" value={item.metricas?.investimento ?? '-'} />
                        <MetricPill label="Total Peds" value={item.metricas?.total_pedidos ?? '-'} />
                        <MetricPill label="Ads (Peds)" value={item.metricas?.ads_pedidos ?? '-'} />
                        <MetricPill label="Carrinho" value={item.metricas?.carrinho ?? '-'} />
                        <MetricPill label="Margem" value={item.metricas?.margem ? `${item.metricas.margem}%` : '-'} />
                        <MetricPill label="ACOS" value={item.metricas?.acos ? `${item.metricas.acos}%` : '-'} />
                        <MetricPill label="TACOS" value={item.metricas?.tacos ? `${item.metricas.tacos}%` : '-'} />
                        <MetricPill label="CTR" value={item.metricas?.ctr ? `${item.metricas.ctr}%` : '-'} />
                        <MetricPill label="Conv. Cart" value={item.metricas?.taxa_conversao_carrinho ?? '-'} />
                    </div>
                  </div>

                  <div className="lg:w-1/3 space-y-4">
                    <p className="text-sm text-slate-600 leading-relaxed border-l-2 border-slate-100 pl-4">
                        <span className="font-semibold text-slate-800">Hoje:</span> {item.leitura}
                    </p>
                    {item.comparacao_dia_anterior && (
                      <p className="text-sm text-slate-600 leading-relaxed border-l-2 border-slate-100 pl-4">
                          <span className="font-semibold text-slate-800">Ontem:</span> {item.comparacao_dia_anterior}
                      </p>
                    )}
                  </div>

                  <div className="lg:w-1/3 relative border-l-2 border-slate-100 pl-4 space-y-6">
                    <div>
                      <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-2">Ação Sugerida</div>
                      <p className="text-sm text-slate-800 font-medium leading-relaxed">
                          {item.acao_sugerida}
                      </p>
                    </div>

                    {item.acao_marketing && (
                      <div className="bg-orange-50/50 border border-orange-100/50 p-4 rounded-xl">
                        <div className="flex items-center gap-2 mb-2">
                          <Zap className="h-4 w-4 text-orange-500" />
                          <div className="text-[10px] text-orange-700/80 font-bold uppercase tracking-wider">Ação de Marketing</div>
                        </div>
                        <p className="text-sm text-orange-900 font-medium leading-relaxed">
                            {item.acao_marketing}
                        </p>
                      </div>
                    )}
                  </div>

                </div>
              </div>
            );
          })}

        </div>
      )}

      {/* ── EMPTY STATE ── */}
      {!report && !loading && !error && (
        <div className="text-center py-24 text-slate-400 border border-slate-200 border-dashed rounded-2xl bg-slate-50/50 mt-4">
          <Bot className="h-12 w-12 mx-auto mb-4 text-slate-300" />
          <p className="text-sm font-semibold text-slate-600">Selecione uma data e execute a análise.</p>
          <p className="text-xs mt-1 text-slate-400">A Guilhermina processará os dados do dia em alguns segundos.</p>
        </div>
      )}
    </div>
  )
}

