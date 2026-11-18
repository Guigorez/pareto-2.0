'use client'

import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ArrowRight, ArrowUpRight, Check, ChevronDown, RefreshCw } from 'lucide-react'
import { isAxiosError } from 'axios'
import { toast } from 'sonner'
import { useQuery } from '@tanstack/react-query'
import { Button, BareButton } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useUserContext } from '@/context/UserContext'
import { cn, formatCurrency } from '@/lib/utils'
import type { MonthlyRetrospectiveResponse } from '@/types/retrospective'
import type { WorkItem } from '@/features/work-management/types'
import api from '@/services/api'
import { activeWork, buildHomePriorities, finiteNumber, isMyWork, sortWork, upcomingPayables, type HomePriority } from './home-model'
import { useHomeOverview } from './use-home-overview'

const MonthlyRetrospectiveModal = dynamic(() => import('@/components/modules/retrospective/MonthlyRetrospectiveModal').then(module => module.MonthlyRetrospectiveModal))
const toneClasses = { danger: 'text-rose-700 dark:text-rose-300', warning: 'text-amber-800 dark:text-amber-300', neutral: 'text-muted-foreground' }

function dateLabel(value?: string, withTime = false) {
  if (!value) return 'Não informado'
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value)
  if (Number.isNaN(date.getTime())) return 'Data não informada'
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', ...(withTime ? { hour: '2-digit', minute: '2-digit' } as const : {}) }).format(date)
}

interface SourceState {
  isPending: boolean
  isError: boolean
  isFetching: boolean
  dataUpdatedAt: number
  refetch: () => unknown
}

function SourceNotice({ label, query }: { label: string; query: SourceState }) {
  if (!query.isError && !query.isPending) return null
  return <div className={cn('flex flex-wrap items-center justify-between gap-2 py-2 text-xs', query.isError ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground')} role="status">
    <span className="flex items-center gap-2">{query.isPending && !query.isError ? <Spinner size="xs" variant="muted" /> : null}
      {query.isError ? `${label}: ${query.dataUpdatedAt ? 'a atualização falhou; exibindo a última consulta.' : 'não foi possível consultar.'}` : `Consultando ${label.toLocaleLowerCase('pt-BR')}…`}
    </span>
    {query.isError ? <Button variant="ghost" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching} aria-label={`Tentar consultar ${label.toLocaleLowerCase('pt-BR')} novamente`}>Tentar novamente</Button> : null}
  </div>
}

function PriorityRow({ item, queriedAt }: { item: HomePriority; queriedAt: number }) {
  const [expanded, setExpanded] = useState(false)
  const detailId = useId()
  return <article className="border-t border-border py-5">
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className={cn('inline-flex items-center gap-1.5 font-medium', toneClasses[item.tone])}><span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{item.label}</span>
      <span className="text-muted-foreground">{item.area}</span>
    </div>
    <h3 className="text-sm font-medium leading-relaxed text-foreground [overflow-wrap:anywhere]">{item.title}</h3>
    <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{item.description}</p>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs leading-relaxed text-muted-foreground">{item.owner}{item.dueDate ? ` · ${dateLabel(item.dueDate)}` : ''}</p>
      <Button variant="outline" size="sm" className="min-h-9 max-sm:min-h-11" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-controls={detailId}>{expanded ? 'Fechar detalhes' : 'Ver detalhes'}<ChevronDown className={cn('size-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden="true" /></Button>
    </div>
    {expanded ? <div id={detailId} className="mt-4 rounded-lg bg-muted/35 p-4">
      <h4 className="text-xs font-medium text-foreground">Origem da situação</h4>
      <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{item.description}</p>
      <dl className="mt-4 grid grid-cols-1 gap-3 text-xs min-[420px]:grid-cols-2">
        <div><dt className="text-muted-foreground">Registro</dt><dd className="mt-1">{item.sourceLabel}</dd></div>
        <div><dt className="text-muted-foreground">Responsável</dt><dd className="mt-1">{item.owner}</dd></div>
        <div><dt className="text-muted-foreground">Data do registro</dt><dd className="mt-1">{dateLabel(item.updatedAt, true)}</dd></div>
        <div><dt className="text-muted-foreground">Consulta à fonte</dt><dd className="mt-1">{queriedAt ? dateLabel(new Date(queriedAt).toISOString(), true) : 'Não informada'}</dd></div>
      </dl>
      {item.href ? <Button asChild variant="outline" size="sm" className="mt-4 min-h-9 max-sm:min-h-11"><Link href={item.href}>{item.action}<ArrowUpRight className="size-3.5" aria-hidden="true" /></Link></Button> : null}
    </div> : null}
  </article>
}

function WorkRow({ item, onComplete, busy, canComplete }: { item: WorkItem; onComplete: (id: number) => void; busy: boolean; canComplete: boolean }) {
  return <div className="flex items-start gap-3 border-t border-border py-4">
    {canComplete ? <BareButton type="button" onClick={() => onComplete(item.id)} disabled={busy} aria-label={`Concluir tarefa: ${item.title}`} className="group -ml-2 -mt-1.5 flex size-9 shrink-0 items-center justify-center max-sm:size-11">
      {busy ? <Spinner size="xs" variant="muted" /> : <span className="flex size-4 items-center justify-center rounded border border-muted-foreground/60 transition-colors group-hover:border-foreground"><Check className="size-3 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" /></span>}
    </BareButton> : null}
    <Link href={`/tarefas?task_id=${item.id}`} className="min-w-0 flex-1 rounded-sm text-[13px] leading-relaxed underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
      <span className="block [overflow-wrap:anywhere]">{item.title}</span><span className="mt-1 block text-xs text-muted-foreground">{item.due_date ? dateLabel(item.due_date) : 'Sem prazo'}{item.project ? ` · ${item.project}` : ''}</span>
    </Link>
  </div>
}

function SummaryMetric({ label, value, note, href, query, allowed, demoUnavailable = false }: {
  label: string; value: string | null; note: string; href?: string; query: SourceState; allowed: boolean; demoUnavailable?: boolean
}) {
  return <div className="min-w-0 py-3.5 first:pt-0 last:pb-0 sm:py-0 sm:pl-6 first:sm:pl-0">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-2 text-2xl font-medium tracking-tight tabular-nums [overflow-wrap:anywhere]">{!allowed ? 'Sem acesso' : demoUnavailable ? 'Não disponível' : query.isPending ? <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><Spinner size="xs" variant="muted" />Consultando</span> : value ?? 'Indisponível'}</p>
    <p className={cn('mt-1.5 text-xs leading-relaxed', query.isError && allowed ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground')}>{!allowed ? 'Restrito ao seu perfil.' : demoUnavailable ? 'Indicador não incluído na demonstração.' : query.isError ? query.dataUpdatedAt ? 'Última consulta; atualização indisponível.' : 'A fonte não respondeu.' : note}</p>
    {allowed && !demoUnavailable ? <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {href ? <Link href={href} className="inline-flex min-h-7 items-center gap-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">Abrir origem<ArrowUpRight className="size-3" aria-hidden="true" /></Link> : null}
      {query.dataUpdatedAt ? <span>Consulta {new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(query.dataUpdatedAt)}</span> : null}
      {query.isError ? <Button variant="ghost" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>Tentar novamente</Button> : null}
    </div> : null}
  </div>
}

export function HomeOverview() {
  const { currentUser, activeCompany, activeCompanySlug } = useUserContext()
  const [now, setNow] = useState(() => new Date())
  const [showAll, setShowAll] = useState(false)
  const [isRetroOpen, setIsRetroOpen] = useState(false)
  const data = useHomeOverview(now)
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(timer) }, [])
  const retroQuery = useQuery({
    queryKey: ['home-retrospective', activeCompanySlug, currentUser?.id, data.period.monthStart], enabled: isRetroOpen && data.access.sales && data.live,
    queryFn: async ({ signal }) => (await api.get<MonthlyRetrospectiveResponse>('/sales/analytics/retrospective', { signal })).data, staleTime: 300_000,
  })
  const actorIds = [currentUser?.id, currentUser?.db_id].filter((id): id is string => Boolean(id))
  const tasks = data.access.tasks ? activeWork(data.tasks.data || []) : []
  const myTasks = sortWork(tasks.filter(item => isMyWork(item, actorIds)))
  const blockedTasks = myTasks.filter(item => item.status === 'blocked' || item.status === 'waiting_third_party')
  const myOpenTasks = myTasks.filter(item => item.status !== 'blocked' && item.status !== 'waiting_third_party')
  const priorities = buildHomePriorities({ tasks, postings: data.access.postings ? data.postings.data || [] : [], notifications: data.live ? data.notifications.data || [] : [], actorIds, ...data.period })
  const sources = [data.access.tasks ? { label: 'Trabalho', query: data.tasks } : null, data.access.postings && data.live ? { label: 'Financeiro', query: data.postings } : null, data.live ? { label: 'Notificações', query: data.notifications } : null].filter(source => source !== null)
  const unavailable = sources.some(source => source.query.isError)
  const loading = sources.some(source => source.query.isPending)
  const salesRevenue = finiteNumber(data.sales.data?.kpis?.total_revenue)
  const contribution = finiteNumber(data.dre.data?.contribution_margin)
  const payableCount = data.postings.data ? upcomingPayables(data.postings.data, data.period.today, data.period.upcomingEnd).length : null
  const hour = Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: currentUser?.timezone || 'America/Sao_Paulo' }).format(now))
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const firstName = currentUser?.nickname || currentUser?.name?.split(' ')[0]
  const dayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: currentUser?.timezone || 'America/Sao_Paulo' }).format(now)
  function completeTask(taskId: number) {
    data.completion.mutate(taskId, { onSuccess: () => toast.success('Tarefa concluída.'), onError: error => {
      const detail = isAxiosError(error) ? error.response?.data?.detail : undefined
      toast.error(typeof detail === 'string' ? detail : 'Não foi possível concluir a tarefa. Abra o registro para conferir as pendências.')
    } })
  }
  function refresh() {
    for (const source of sources) void source.query.refetch()
    if (data.access.sales) void data.sales.refetch()
    if (data.access.dre && data.live) void data.dre.refetch()
  }
  if (!data.ready) return <div className="flex min-h-[55dvh] items-center justify-center"><Spinner size="lg" variant="muted" label="Carregando início…" /></div>
  return <div className="mx-auto w-full max-w-6xl px-2 py-3 sm:px-8 sm:py-10 lg:px-10" data-testid="home-priorities">
    <header className="mb-7 sm:mb-9">
      <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 border-b border-border pb-3 sm:pb-4 text-xs text-muted-foreground"><span className="capitalize">{dayLabel}</span><span>{activeCompany?.trading_name || activeCompany?.name || 'Empresa atual'}</span></div>
      <h1 className="text-2xl font-medium tracking-[-0.03em] text-foreground sm:text-[32px]">{greeting}{firstName ? `, ${firstName}` : ''}.</h1>
      <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">{unavailable ? 'Parte da operação está sem atualização. Confira as fontes antes de decidir.' : loading ? 'Reunindo as situações da operação e seu trabalho.' : priorities.length ? `${priorities.length} ${priorities.length === 1 ? 'situação para acompanhar' : 'situações para acompanhar'}. Suas prioridades estão aqui.` : 'Seu trabalho e os próximos compromissos, em um só lugar.'}</p>
    </header>
    <div className="grid grid-cols-1 gap-9 lg:grid-cols-[minmax(0,1.6fr)_minmax(240px,1fr)]">
      <section aria-labelledby="home-attention" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="home-attention" className="text-base font-medium tracking-tight">Precisa de atenção</h2><span className="text-xs text-muted-foreground">{unavailable ? 'Consulta parcial' : loading ? 'Consultando fontes' : `${priorities.length} ${priorities.length === 1 ? 'situação' : 'situações'}`}</span></div>
        {sources.map(source => <SourceNotice key={source.label} {...source} />)}
        {(showAll ? priorities : priorities.slice(0, 3)).map(item => <PriorityRow key={item.id} item={item} queriedAt={data[item.source].dataUpdatedAt} />)}
        {!priorities.length && !loading ? <div className="border-t border-border py-7"><h3 className="text-sm font-medium">{unavailable ? 'As prioridades não puderam ser confirmadas.' : 'Nenhuma prioridade nas fontes consultadas.'}</h3><p className="mt-2 max-w-[55ch] text-[13px] leading-relaxed text-muted-foreground">{unavailable ? 'Tente consultar novamente. Uma falha de atualização não significa ausência de pendências.' : 'Este resumo reúne tarefas com prioridade, alertas recentes e pagamentos próximos do vencimento.'}</p></div> : null}
        {priorities.length > 3 ? <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowAll(value => !value)}>{showAll ? 'Mostrar menos' : `Ver todas as ${priorities.length} situações`}<ChevronDown className={cn('size-3.5', showAll && 'rotate-180')} /></Button> : null}
      </section>
      <aside aria-labelledby="home-work" className="min-w-0 border-t border-border pt-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="home-work" className="text-base font-medium tracking-tight">Meu trabalho</h2>{data.access.tasks && data.tasks.data ? <span className="text-xs text-muted-foreground">{myTasks.length} pendentes</span> : null}</div>
        {!data.access.tasks ? <p className="border-t border-border py-5 text-[13px] text-muted-foreground">O módulo Trabalho está restrito ao seu perfil.</p> : <>
          <SourceNotice label="Suas tarefas" query={data.tasks} />
          {myOpenTasks.slice(0, 4).map(item => <WorkRow key={item.id} item={item} busy={data.completion.isPending} onComplete={completeTask} canComplete={!data.tasks.isError && item.status !== 'review' && item.approval_state !== 'pending'} />)}
          {!myOpenTasks.length && data.tasks.data ? <p className="border-t border-border py-5 text-[13px] leading-relaxed text-muted-foreground">{blockedTasks.length ? 'Seus trabalhos em aberto estão aguardando desbloqueio ou retorno.' : 'Nenhuma tarefa em aberto atribuída a você.'}</p> : null}
          {blockedTasks.length ? <div className="mt-7"><h3 className="text-sm font-medium">Trabalho bloqueado <span className="ml-1 text-xs text-muted-foreground">{blockedTasks.length}</span></h3>{blockedTasks.slice(0, 2).map(item => <div key={item.id} className="mt-4"><Link href={`/tarefas?task_id=${item.id}`} className="text-[13px] leading-relaxed underline-offset-4 hover:underline">{item.title}</Link><p className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{item.blocked_reason || `Aguardando ${item.waiting_third_party_entity || 'retorno de terceiro'}.`}</p></div>)}</div> : null}
          <Link href="/tarefas" className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-sm text-xs font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">Abrir meu trabalho<ArrowRight className="size-3.5" aria-hidden="true" /></Link>
        </>}
      </aside>
    </div>
    <section aria-labelledby="home-company" className="mt-8 sm:mt-10 border-t border-border pt-6 sm:pt-7">
      <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-3"><h2 id="home-company" className="text-base font-medium tracking-tight">A empresa em resumo</h2><span className="text-xs text-muted-foreground">{dateLabel(data.period.monthStart)} – {dateLabel(data.period.today)}</span></div>
      <div className="card-surface-elevated rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <SummaryMetric label="Vendas no mês" value={salesRevenue === null ? null : formatCurrency(salesRevenue)} note="Acumulado do mês até hoje." href="/vendas" query={data.sales} allowed={data.access.sales} />
          <SummaryMetric label="Margem de contribuição" value={contribution === null ? null : formatCurrency(contribution)} note={data.dre.data?.taxes_mode === 'estimated' ? 'DRE · tributos estimados.' : 'Resultado da DRE no período.'} query={data.dre} allowed={data.access.dre} demoUnavailable={!data.live} />
          <SummaryMetric label="A pagar nos próximos 7 dias" value={payableCount === null ? null : `${payableCount} ${payableCount === 1 ? 'compromisso' : 'compromissos'}`} note={`${dateLabel(data.period.today)} – ${dateLabel(data.period.upcomingEnd)} · sem baixa registrada.`} href={`/financeiro/lancamentos?type=payable&start_date=${data.period.today}&end_date=${data.period.upcomingEnd}&date_basis=due_date`} query={data.postings} allowed={data.access.postings} demoUnavailable={!data.live} />
        </div>
      </div>
      <p className="mt-4 sm:mt-5 text-xs leading-relaxed text-muted-foreground">Fontes: Vendas, DRE e lançamentos financeiros, conforme seu acesso. Os horários indicam a consulta; não a última sincronização das integrações.</p>
    </section>
    <footer className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <Button variant="ghost" size="sm" onClick={refresh} disabled={sources.some(source => source.query.isFetching) || data.sales.isFetching || data.dre.isFetching} className="gap-2"><RefreshCw className="size-3.5" aria-hidden="true" />Atualizar resumo</Button>
      {data.access.sales && data.live ? <Button variant="ghost" size="sm" onClick={() => setIsRetroOpen(true)}>Retrospectiva do mês<ArrowUpRight className="size-3.5" aria-hidden="true" /></Button> : null}
    </footer>
    {isRetroOpen && retroQuery.isError ? <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 text-xs text-rose-700 dark:text-rose-300"><p>Não foi possível consultar a retrospectiva.</p><Button variant="outline" size="sm" onClick={() => void retroQuery.refetch()} disabled={retroQuery.isFetching}>Tentar novamente</Button><Button variant="ghost" size="sm" onClick={() => setIsRetroOpen(false)}>Fechar</Button></div> : null}
    {isRetroOpen && !retroQuery.isError ? <MonthlyRetrospectiveModal open={isRetroOpen} onOpenChange={setIsRetroOpen} data={retroQuery.data || null} isLoading={retroQuery.isPending} /> : null}
  </div>
}
