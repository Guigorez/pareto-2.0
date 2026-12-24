'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  CalendarSync,
  CheckCircle2,
  Clock3,
  Eye,
  GitBranch,
  Hash,
  KeyRound,
  Landmark,
  List as ListIcon,
  LockKeyhole,
  Mail,
  Map as MapIcon,
  Megaphone,
  Network,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Ship,
  SlidersHorizontal,
  SquareCheckBig,
  Trash2,
  TrendingUp,
  Truck,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

import { usePresence } from '@/context/PresenceContext'
import { useUserContext } from '@/context/UserContext'
import api from '@/services/api'
import { useCreateMember, useMembers, type Member } from '@/hooks/use-members'
import { useCreateTeam, useTeams } from '@/hooks/use-teams'
import {
  useActivateCoverage,
  useAssignUserFunction,
  useAssignResponsibility,
  useAssignUserTeam,
  useCancelCoverage,
  useCreateCoverage,
  useCreateOrganizationFunction,
  useCreateOperationalResponsibility,
  useUserEffectiveAccess,
  useUserFunctionAssignments,
  useRemoveUserTeam,
  useUserTeamMemberships,
  type AccessCapability,
  type CoveragePlan,
  type OperationalResponsibility,
  type OrganizationFunction,
  type OrganizationOverview,
  type UserFunctionAssignment,
  type UserResponsibilityAssignment,
  type UserTeamMembership,
} from '@/hooks/use-organization'
import { fetchWorkBoards } from '@/features/work-management/api'
import { useWorkItems } from '@/features/work-management/use-work-items'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { BareButton, Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { SearchInput } from '@/components/ui/search-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { StatusBadge } from '@/components/ui/status-badge'
import { ResponsibilityChecklistTemplateEditor } from './ResponsibilityChecklistTemplateEditor'
import { VirtualOfficeSvg } from './VirtualOfficeSvg'
import mobile from './admin-mobile.module.css'
import {
  RESPONSIBILITY_PRESETS,
  responsibilityPresetGroupLabels,
  type ResponsibilityPreset,
} from './organization-access-presets'
import {
  PERSON_ACCESS_RECOMMENDATIONS,
  matchesPersonRecommendation,
  normalizePersonMatch,
} from './people-access-recommendations'

const authorityLevelLabels: Record<string, string> = {
  execution: 'Execução',
  supervision: 'Supervisão',
  management: 'Gerência',
  director: 'Diretoria',
}

const capabilityResourceLabels: Record<string, string> = {
  tasks: 'Tarefas',
  teams: 'Equipes',
  sales: 'Vendas',
  marketing: 'Marketing',
  operations: 'Operação',
  inventory: 'Inventário',
  procurement: 'Procurement e importação',
  finance: 'Financeiro',
  it: 'TI',
  access: 'Organização e acessos',
}

const capabilityActionLabels: Record<string, string> = {
  view_own: 'Visualizar próprias',
  view_team: 'Visualizar equipe',
  view_company: 'Visualizar empresa',
  create: 'Criar',
  edit: 'Editar',
  create_edit: 'Criar/Editar',
  assign: 'Atribuir',
  change_priority: 'Alterar prioridade',
  approve: 'Aprovar',
  cancel: 'Cancelar',
  audit: 'Auditar',
  view: 'Visualizar',
  manage: 'Gerenciar',
  manage_labels: 'Gerenciar etiquetas',
  manage_supplier: 'Gerenciar fornecedores',
  update: 'Atualizar',
  manage_members: 'Gerenciar membros',
  manage_roles: 'Gerenciar papéis',
  manage_responsibilities: 'Gerenciar responsabilidades',
  manage_coverage: 'Gerenciar coberturas',
  boards_manage: 'Gerenciar quadros',
  columns_manage: 'Gerenciar colunas',
  tags_manage: 'Gerenciar etiquetas',
  calendar_manage: 'Gerenciar calendário',
  activity_view: 'Consultar histórico',
  block_manage: 'Gerenciar bloqueios',
  sync: 'Sincronizar',
  goals_manage: 'Gerenciar metas',
  goals_activity: 'Registrar acompanhamento',
  sop_manage: 'Gerenciar planejamento',
  sop_export: 'Exportar compras planejadas',
  margin_view: 'Consultar análise de margem',
  ads_groups_manage: 'Gerenciar grupos ADS',
  ads_spend_manage: 'Gerenciar gastos ADS',
  ads_import: 'Importar gastos ADS',
  ads_reprocess: 'Reprocessar anúncios',
  ads_safety_manage: 'Gerenciar segurança ADS',
  manage_visibility: 'Gerenciar visibilidade',
  groups_manage: 'Gerenciar grupos',
  orders_manage: 'Gerenciar pedidos',
  operations_manage: 'Gerenciar operações',
  documents_manage: 'Gerenciar documentos',
  notes_manage: 'Gerenciar notas',
  factories_manage: 'Gerenciar fábricas',
  catalog_manage: 'Gerenciar catálogo',
  taxes_manage: 'Gerenciar tributos',
  simulate: 'Simular',
  reports_export: 'Exportar relatórios',
  labels_export: 'Exportar etiquetas',
  sync_sop: 'Sincronizar com S&OP',
  recurring_manage: 'Gerenciar recorrências',
  categories_manage: 'Gerenciar categorias',
  dre_manage: 'Gerenciar DRE',
  boleto_parse: 'Ler boleto',
  marketplace_manage: 'Gerenciar marketplaces',
  marketplace_confirm: 'Confirmar consolidação',
  lisalog_manage: 'Gerenciar LisaLog',
  lisalog_export: 'Exportar LisaLog',
  members_manage: 'Gerenciar pessoas',
  teams_manage: 'Gerenciar equipes',
  functions_manage: 'Gerenciar funções',
  assignments_manage: 'Gerenciar atribuições',
  export: 'Exportar',
}

function capabilityDisplayName(key: string) {
  const [resource, action] = key.split('.')
  if (resource === 'tasks' && ['view', 'view_own', 'view_team', 'view_company'].includes(action)) {
    return 'Tarefas · Ver'
  }
  if (resource === 'tasks' && ['create', 'edit'].includes(action)) {
    return 'Tarefas · Criar/Editar'
  }
  return `${capabilityResourceLabels[resource] || resource} · ${capabilityActionLabels[action] || action || key}`
}

function grantSourceLabel(sourceType: string | null | undefined, sourceName: string | null | undefined) {
  if (sourceName) return sourceName
  const labels: Record<string, string> = {
    responsibility: 'Responsabilidade',
    team_authority: 'Autoridade no time',
    coverage: 'Cobertura temporária',
    role: 'Configuração legada',
  }
  return labels[sourceType || ''] || 'Acesso concedido'
}

const guidedSteps = [
  { label: 'Pessoa e equipe', icon: Users },
  { label: 'Responsabilidades', icon: GitBranch },
  { label: 'Revisão', icon: CheckCircle2 },
] as const

const STANDARD_TEAM_RECOMMENDATIONS = [
  { name: 'Financeiro', description: 'Lançamentos, pagamentos, DRE e rotinas financeiras.' },
  { name: 'Procurement e Importação', description: 'Compras, fornecedores e operações de importação.' },
  { name: 'Operações e Logística', description: 'Estoque, inventário, etiquetas, despacho e RMA.' },
  { name: 'Marketing', description: 'Mídia, anúncios e ações de marketing.' },
  { name: 'Vendas', description: 'Metas, acompanhamento e operação comercial.' },
  { name: 'TI', description: 'Demandas e responsabilidades de tecnologia.' },
] as const

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function initials(name: string | null | undefined) {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

const personAvatarSizes = {
  sm: 'size-9 text-[11px]',
  md: 'size-10 text-xs',
  lg: 'size-[54px] text-sm',
} as const

function PersonAvatar({
  name,
  email,
  avatarUrl,
  online = false,
  size = 'md',
  className,
}: {
  name: string | null | undefined
  email?: string | null
  avatarUrl?: string | null
  online?: boolean
  size?: keyof typeof personAvatarSizes
  className?: string
}) {
  return (
    <div className={cn('relative shrink-0', className)}>
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-full border border-[var(--aurora-line)] bg-[var(--aurora-neutral)] font-mono font-semibold text-[var(--aurora-ink)]',
          personAvatarSizes[size],
        )}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name || email || 'Pessoa'}
            className="size-full object-cover"
          />
        ) : (
          initials(name || email)
        )}
      </div>
      {online && (
        <span
          className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-[var(--aurora-green)] ring-2 ring-[var(--aurora-canvas)]"
          title="Online agora"
        />
      )}
    </div>
  )
}

const officePillClass =
  'inline-flex max-w-full items-center gap-1 rounded-md bg-[var(--aurora-neutral)] px-2 py-1 text-[11px] font-medium leading-tight text-[var(--aurora-ink)]'

const PARETO_EASE_CLASS = 'ease-[cubic-bezier(0.22,1,0.36,1)]'
const tactilePressClass = `transition-[background-color,color,border-color,box-shadow,transform,opacity] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97]`

const auroraCardClass =
  'rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs'

const auroraOutlineButtonClass =
  `h-8 gap-1.5 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)] ${tactilePressClass}`

const auroraPrimaryButtonClass =
  `h-8 gap-1.5 bg-[var(--aurora-purple)] text-white hover:bg-[var(--aurora-deep)] dark:text-[#221b35] ${tactilePressClass}`

function toIsoOrUndefined(value: string) {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function formatDateShort(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(date)
}

function localDateKey(value: string | null | undefined) {
  if (!value) return ''
  const literal = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (literal && value.length <= 10) return `${literal[1]}-${literal[2]}-${literal[3]}`
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function taskTimeLabel(value: string | null | undefined) {
  if (!value) return '—'
  if (!value.includes('T')) return 'Dia inteiro'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(date)
}

function coverageStatusLabel(status: string) {
  if (status === 'active') return 'Ativa'
  if (status === 'draft') return 'Rascunho'
  if (status === 'expired') return 'Expirada'
  if (status === 'cancelled') return 'Encerrada'
  return status
}

function firstNameOf(name: string | null | undefined) {
  return (name || '?').trim().split(/\s+/)[0] || '?'
}

const responsibilityGroupIcons: Record<string, typeof GitBranch> = {
  tasks: SquareCheckBig,
  finance: Landmark,
  sales: TrendingUp,
  marketing: Megaphone,
  procurement: Ship,
  operations: Truck,
  management: BriefcaseBusiness,
}

function ResponsibilityGroupIcon({ group }: { group?: string }) {
  const Icon = (group && responsibilityGroupIcons[group]) || GitBranch
  return <Icon className="size-4 shrink-0 text-[var(--aurora-purple)]" />
}

function StackedAvatars({
  people,
  limit = 3,
  size = 'sm',
}: {
  people: Member[]
  limit?: number
  size?: 'xs' | 'sm'
}) {
  if (!people.length) return null
  const visible = people.slice(0, limit)
  const avatarClass = size === 'xs' ? 'size-5 text-[9px]' : 'size-[22px] text-[9px]'
  return (
    <span className="inline-flex items-center">
      {visible.map((person, index) => (
        <span
          key={person.id}
          title={person.full_name || person.email}
          className={cn(
            'inline-flex items-center justify-center overflow-hidden rounded-full border border-[var(--aurora-line)] bg-[var(--aurora-neutral)] font-mono font-semibold text-[var(--aurora-ink)] ring-2 ring-[var(--aurora-canvas)]',
            avatarClass,
            index > 0 && '-ml-1.5',
          )}
        >
          {person.avatar_base64 ? (
            <img src={person.avatar_base64} alt={person.full_name || person.email} className="size-full object-cover" />
          ) : (
            initials(person.full_name || person.email)
          )}
        </span>
      ))}
    </span>
  )
}

type TeamOption = {
  key: string
  kind: 'team' | 'channel'
  id: number
  name: string
  description?: string
  members: Member[]
}

type AuthorityLevel = 'execution' | 'supervision' | 'management' | 'director'

type GuidedSetupDraft = {
  memberId: string
  teamId: string
  teamAuthority: AuthorityLevel
  responsibilityIds: number[]
}

type CapabilityOption = {
  id: number
  key: string
  resource: string
  action: string
  description?: string | null
  is_sensitive: boolean
  implemented: boolean
}

type CapabilityDisplayRow = {
  id: string
  resource: string
  title: string
  detail?: string
  actionLabel: string
  capabilityIds: number[]
  is_sensitive: boolean
  fixed?: boolean
  searchText: string
}

function matchesTeamName(teamName: string, aliases: string[]) {
  const normalizedTeam = normalizePersonMatch(teamName)
  const compactTeam = normalizedTeam.replace(/[^a-z0-9]/g, '')
  return aliases.some((alias) => {
    const normalizedAlias = normalizePersonMatch(alias)
    const compactAlias = normalizedAlias.replace(/[^a-z0-9]/g, '')
    return normalizedTeam === normalizedAlias
      || normalizedTeam.includes(normalizedAlias)
      || normalizedAlias.includes(normalizedTeam)
      || compactTeam.includes(compactAlias)
      || compactAlias.includes(compactTeam)
  })
}

function capabilityIdsForPreset(preset: ResponsibilityPreset, capabilities: CapabilityOption[]) {
  const capabilityIdByKey = new Map(
    capabilities
      .filter((capability) => capability.implemented)
      .map((capability) => [capability.key, capability.id]),
  )
  return preset.capabilityKeys
    .map((key) => capabilityIdByKey.get(key))
    .filter((id): id is number => id !== undefined)
}

function ResponsibilityPresetPicker({
  capabilities,
  selectedPresetId,
  onSelect,
}: {
  capabilities: CapabilityOption[]
  selectedPresetId?: string
  onSelect: (preset: ResponsibilityPreset, capabilityIds: number[]) => void
}) {
  const availablePresets = useMemo(
    () => RESPONSIBILITY_PRESETS.map((preset) => ({
      ...preset,
      capabilityIds: capabilityIdsForPreset(preset, capabilities),
    })).filter((preset) => preset.capabilityIds.length > 0),
    [capabilities],
  )
  const groupedPresets = useMemo(
    () => availablePresets.reduce<Partial<Record<ResponsibilityPreset['group'], typeof availablePresets>>>((groups, preset) => {
      groups[preset.group] = [...(groups[preset.group] || []), preset]
      return groups
    }, {}),
    [availablePresets],
  )

  if (!availablePresets.length) return null

  return (
    <div className="space-y-3 rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-tint)] p-4 motion-safe:animate-enter-smooth">
      <div className="flex items-start gap-2">
        <SlidersHorizontal className="mt-0.5 size-4 shrink-0 text-[var(--aurora-purple)]" />
        <div>
          <p className="text-xs font-semibold">Começar por um modelo recomendado</p>
          <p className="mt-1 text-[11px] text-[var(--aurora-muted)]">Um clique preenche o nome e todas as ações reais desta atividade. Você ainda pode ajustar antes de salvar.</p>
        </div>
      </div>
      <div className="space-y-3">
        {Object.entries(groupedPresets).map(([group, presets]) => (
          <div key={group} className="space-y-1.5">
            <p className="text-[11px] font-medium text-[var(--aurora-muted)]">{responsibilityPresetGroupLabels[group as ResponsibilityPreset['group']]}</p>
            <div className="flex flex-wrap gap-1.5">
              {presets?.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  size="sm"
                  variant={selectedPresetId === preset.id ? 'default' : 'outline'}
                  className={cn(`h-auto min-h-8 whitespace-normal px-2.5 py-1.5 text-left text-[11px] ${tactilePressClass}`, mobile.presetButton)}
                  title={preset.description}
                  onClick={() => onSelect(preset, preset.capabilityIds)}
                >
                  {preset.name} · {preset.capabilityIds.length}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function CapabilitySelector({
  capabilities,
  selected,
  onChange,
}: {
  capabilities: CapabilityOption[]
  selected: number[]
  onChange: (next: number[]) => void
}) {
  const [search, setSearch] = useState('')
  const activeCapabilities = useMemo(
    () => capabilities.filter((capability) => capability.implemented),
    [capabilities],
  )
  const displayCapabilities = useMemo<CapabilityDisplayRow[]>(() => {
    const rows: CapabilityDisplayRow[] = []
    const taskCapabilities = capabilities.filter((capability) => capability.key.startsWith('tasks.'))
    const taskCreateEditIds = taskCapabilities
      .filter((capability) => capability.implemented && ['tasks.create', 'tasks.edit'].includes(capability.key))
      .map((capability) => capability.id)

    // Task visibility is a product rule, not a checkbox: every company
    // member sees shared work, while private tasks remain owner-only.
    if (taskCapabilities.length > 0) {
      rows.push({
        id: 'tasks.view',
        resource: 'tasks',
        title: 'Ver',
        detail: 'Tarefas não privadas ficam visíveis para toda a empresa.',
        actionLabel: 'Ver',
        capabilityIds: [],
        is_sensitive: false,
        fixed: true,
        searchText: 'tarefas ver visualizar visualizar tarefas empresa compartilhadas',
      })
      if (taskCreateEditIds.length > 0) {
        rows.push({
          id: 'tasks.create_edit',
          resource: 'tasks',
          title: 'Criar/Editar',
          detail: 'Criar novas tarefas e alterar tarefas compartilhadas.',
          actionLabel: 'Criar/Editar',
          capabilityIds: taskCreateEditIds,
          is_sensitive: false,
          searchText: 'tarefas criar editar criar editar',
        })
      }
    }

    activeCapabilities
      .filter((capability) => !capability.key.startsWith('tasks.'))
      .forEach((capability) => {
        const actionKey = capability.key.split('.')[1] || capability.key
        rows.push({
          id: `capability-${capability.id}`,
          resource: capability.resource,
          title: capability.description || capabilityActionLabels[actionKey] || capability.resource,
          actionLabel: capabilityActionLabels[actionKey] || actionKey,
          capabilityIds: [capability.id],
          is_sensitive: capability.is_sensitive,
          searchText: [capability.description, capability.key, capability.resource, actionKey].filter(Boolean).join(' '),
        })
      })

    return rows
  }, [activeCapabilities, capabilities])
  const isRowChecked = (row: CapabilityDisplayRow) => row.fixed === true || (row.capabilityIds.length > 0 && row.capabilityIds.every((id) => selected.includes(id)))
  const filteredCapabilities = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase()
    if (!normalizedSearch) return displayCapabilities
    return displayCapabilities.filter((row) => row.searchText.toLocaleLowerCase().includes(normalizedSearch))
  }, [displayCapabilities, search])
  const grouped = filteredCapabilities.reduce<Record<string, CapabilityDisplayRow[]>>((acc, row) => {
    acc[row.resource] = [...(acc[row.resource] || []), row]
    return acc
  }, {})
  const configurableRows = displayCapabilities.filter((row) => !row.fixed)
  const selectedConfigurableCount = configurableRows.filter(isRowChecked).length

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Label className="text-xs font-semibold">Ações permitidas</Label>
          <p className="mt-1 text-[11px] text-[var(--aurora-muted)]">
            Escolha apenas o que pode ser feito. A visualização de tarefas compartilhadas já é automática.
          </p>
        </div>
        <Badge variant="secondary" className="w-fit text-[10px]">{displayCapabilities.some((row) => row.fixed) ? `Ver automático · ${selectedConfigurableCount} de ${configurableRows.length} configuráveis` : `${selectedConfigurableCount} de ${configurableRows.length} incluídas`}</Badge>
      </div>
      {displayCapabilities.length > 0 && (
        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
          placeholder="Buscar ação..."
          aria-label="Buscar ação"
          size="sm"
        />
      )}
      {displayCapabilities.length > 0 ? (filteredCapabilities.length > 0 ? <div className="space-y-3">
        {Object.entries(grouped).map(([group, items]) => {
          const groupSelectedCount = items.filter(isRowChecked).length
          return (
            <div key={group} className="overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] motion-safe:animate-enter-smooth">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-3 py-2.5">
                <p className="text-xs font-semibold">{capabilityResourceLabels[group] || group}</p>
                <Badge variant="outline" className="text-[10px] font-mono tabular-nums">{groupSelectedCount}/{items.length}</Badge>
              </div>
              <div className={cn('overflow-x-auto', mobile.capabilityScroll)}>
                <Table className={cn('w-full min-w-[560px] text-left text-xs', mobile.capabilityTable)}>
                  <TableHeader className="border-b border-[var(--aurora-line)] bg-[var(--aurora-panel)] text-[11px] font-medium text-[var(--aurora-muted)]">
                    <TableRow><TableHead className="w-10 px-3 py-2" /><TableHead className="px-3 py-2 font-medium">Permissão</TableHead><TableHead className="w-44 px-3 py-2 font-medium">Ação</TableHead><TableHead className="w-24 px-3 py-2 text-right font-medium">Estado</TableHead></TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-[var(--aurora-line)]">
                    {items.map((row) => {
                      const checked = isRowChecked(row)
                      return (
                        <TableRow key={row.id} className={cn(`transition-colors duration-200 ${PARETO_EASE_CLASS}`, checked && 'bg-[var(--aurora-tint)]')}>
                          <TableCell className="px-3 py-3 align-top">
                            {row.fixed ? <span className="inline-flex size-5 items-center justify-center rounded-md bg-[var(--aurora-purple)] text-white dark:text-[#221b35]" aria-label="Sempre ativo"><CheckCircle2 className="size-3.5 motion-safe:animate-pop-in" /></span> : <Checkbox id={row.id} checked={checked} onCheckedChange={(value) => {
                              const next = value === true
                                ? [...new Set([...selected, ...row.capabilityIds])]
                                : selected.filter((id) => !row.capabilityIds.includes(id))
                              onChange(next)
                            }} aria-label={`Selecionar ${row.title}`} />}
                          </TableCell>
                          <TableCell className="px-3 py-3 align-top"><label htmlFor={row.fixed ? undefined : row.id} className={cn('block', !row.fixed && 'cursor-pointer')}><span className="flex items-center gap-1.5 font-medium text-[var(--aurora-ink)]">{row.title}{row.is_sensitive && <LockKeyhole className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />}</span>{row.detail && <span className={cn('mt-1 block text-[10px]', row.fixed ? 'text-[var(--aurora-muted)]' : 'font-mono text-[var(--aurora-muted)]')}>{row.detail}</span>}</label></TableCell>
                          <TableCell className="px-3 py-3 align-top"><Badge variant="outline" className="font-normal">{row.actionLabel}</Badge></TableCell>
                          <TableCell className="px-3 py-3 text-right align-top"><span className={cn(`text-[11px] font-medium transition-colors duration-200 ${PARETO_EASE_CLASS}`, checked ? 'text-[var(--aurora-purple)]' : 'text-[var(--aurora-muted)]')}>{row.fixed ? 'Sempre ativo' : checked ? 'Incluída' : 'Disponível'}</span></TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )
        })}
      </div> : <div className="rounded-lg border border-dashed border-[var(--aurora-line)] p-3 text-xs text-[var(--aurora-muted)]">Nenhuma permissão encontrada para esta busca.</div>) : <div className="rounded-lg border border-dashed border-[var(--aurora-line)] p-3 text-xs text-[var(--aurora-muted)]">Nenhuma capacidade está disponível para atribuição.</div>}
      {capabilities.some((capability) => !capability.implemented) && (
        <p className="text-[11px] text-[var(--aurora-muted)]">
          Outras ações estão em planejamento e não aparecem aqui até serem implementadas.
        </p>
      )}
    </div>
  )
}

function FormActions({ onCancel, pending }: { onCancel: () => void; pending: boolean }) {
  return (
    <div className={cn('flex justify-end gap-2 border-t border-[var(--aurora-line)] pt-4', mobile.formActionsRow)}>
      <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending} className={tactilePressClass}>Cancelar</Button>
      <Button type="submit" size="sm" disabled={pending} className={`gap-1.5 ${tactilePressClass}`}>
        {pending ? <Spinner size="sm" variant="current" /> : <CheckCircle2 className="size-3.5" />}
        Salvar
      </Button>
    </div>
  )
}

export function OrganizationAccessSettings() {
  const { isUserOnline } = usePresence()
  const { currentUser, activeCompany, activeCompanySlug } = useUserContext()
  const [activeTab, setActiveTab] = useState<'people' | 'teams' | 'responsibilities' | 'coverage'>('people')
  const [guidedSetupOpen, setGuidedSetupOpen] = useState(false)
  const membersQuery = useMembers()
  const teamsQuery = useTeams()
  const createTeam = useCreateTeam()
  const createMember = useCreateMember()
  const functionsQuery = useQuery<OrganizationFunction[]>({
    queryKey: ["organization", "functions"],
    queryFn: async () => (await api.get<OrganizationFunction[]>("/organization/functions")).data,
    enabled: activeTab === 'people' || activeTab === 'responsibilities',
  })
  const capabilitiesQuery = useQuery<AccessCapability[]>({
    queryKey: ["organization", "capabilities"],
    queryFn: async () => (await api.get<AccessCapability[]>("/organization/capabilities")).data,
    enabled: activeTab === 'responsibilities',
  })
  const responsibilitiesQuery = useQuery<OperationalResponsibility[]>({
    queryKey: ["organization", "responsibilities"],
    queryFn: async () => (await api.get<OperationalResponsibility[]>("/organization/responsibilities")).data,
    enabled: activeTab !== 'teams' || guidedSetupOpen,
  })
  const overviewQuery = useQuery<OrganizationOverview>({
    queryKey: ["organization", "overview"],
    queryFn: async () => (await api.get<OrganizationOverview>("/organization/overview")).data,
    enabled: activeTab !== 'coverage',
  })
  const createFunction = useCreateOrganizationFunction()
  const createResponsibility = useCreateOperationalResponsibility()
  const assignUserFunction = useAssignUserFunction()
  const assignResponsibility = useAssignResponsibility()
  const assignUserTeam = useAssignUserTeam()
  const removeUserTeam = useRemoveUserTeam()
  const coveragePlansQuery = useQuery<CoveragePlan[]>({
    queryKey: ["organization", "coverage"],
    queryFn: async () => (await api.get<CoveragePlan[]>("/organization/coverage")).data,
    enabled: activeTab === 'coverage',
  })
  const createCoverage = useCreateCoverage()
  const activateCoverage = useActivateCoverage()
  const cancelCoverage = useCancelCoverage()
  const workItemsQuery = useWorkItems()
  const workBoardsQuery = useQuery({
    queryKey: ["work-boards"],
    queryFn: fetchWorkBoards,
    staleTime: 60_000,
    enabled: activeTab === 'teams',
  })
  const [functionFormOpen, setFunctionFormOpen] = useState(false)
  const [responsibilityFormOpen, setResponsibilityFormOpen] = useState(false)
  const [newTeamOpen, setNewTeamOpen] = useState(false)
  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamDesc, setNewTeamDesc] = useState('')
  const [creatingTeam, setCreatingTeam] = useState(false)
  const [memberFilter, setMemberFilter] = useState('')
  const [responsibilitySearch, setResponsibilitySearch] = useState('')
  const [selectedTeamKey, setSelectedTeamKey] = useState<string>()
  const [managedTeamKey, setManagedTeamKey] = useState<string>()
  const [teamMemberDraft, setTeamMemberDraft] = useState<{ userId: string; authority_level: AuthorityLevel }>({ userId: '', authority_level: 'execution' })
  const [managedResponsibilityId, setManagedResponsibilityId] = useState<number>()
  const [responsibilityAssignUserId, setResponsibilityAssignUserId] = useState('')
  const [responsibilityAssignReason, setResponsibilityAssignReason] = useState('')
  const [selectedResponsibilityPresetId, setSelectedResponsibilityPresetId] = useState<string>()
  const [recommendedCatalogPending, setRecommendedCatalogPending] = useState(false)
  const [matrixApplyPending, setMatrixApplyPending] = useState(false)
  const [selectedMemberId, setSelectedMemberId] = useState<string>()
  const [peopleLayout, setPeopleLayout] = useState<'map' | 'list'>('map')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [functionAssignmentDraft, setFunctionAssignmentDraft] = useState({ function_id: '', is_primary: false, reason: '' })
  const [teamAssignmentDraft, setTeamAssignmentDraft] = useState<{ team_id: string; authority_level: AuthorityLevel; reason: string }>({ team_id: '', authority_level: 'execution', reason: '' })
  const [responsibilityAssignmentDraft, setResponsibilityAssignmentDraft] = useState({ responsibility_id: '', assignment_kind: 'permanent' as 'permanent' | 'temporary', starts_at: '', ends_at: '', reason: '' })
  const [coverageDraft, setCoverageDraft] = useState({
    absent_user_id: '',
    target_user_id: '',
    responsibility_id: '',
    starts_at: '',
    ends_at: '',
    reason: '',
  })
  const [guidedStep, setGuidedStep] = useState(0)
  const [guidedDraft, setGuidedDraft] = useState<GuidedSetupDraft>({
    memberId: '',
    teamId: '',
    teamAuthority: 'execution',
    responsibilityIds: [],
  })

  const handleCreateTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTeamName.trim()) return
    setCreatingTeam(true)
    try {
      await createTeam.mutateAsync({
        name: newTeamName.trim(),
        description: newTeamDesc.trim(),
      })
      toast.success('Equipe criada com sucesso')
      setNewTeamName('')
      setNewTeamDesc('')
      setNewTeamOpen(false)
    } catch {
      toast.error('Não foi possível criar a equipe')
    } finally {
      setCreatingTeam(false)
    }
  }
  const [functionDraft, setFunctionDraft] = useState({ name: '' })
  const [responsibilityDraft, setResponsibilityDraft] = useState({
    name: '',
    function_id: '',
    capability_ids: [] as number[],
  })

  const members = useMemo(() => membersQuery.data || [], [membersQuery.data])
  const functions = useMemo(() => functionsQuery.data || [], [functionsQuery.data])
  const teams = useMemo(() => teamsQuery.data || [], [teamsQuery.data])
  const capabilities = useMemo(() => capabilitiesQuery.data || [], [capabilitiesQuery.data])
  const implementedCapabilities = useMemo(
    () => capabilities.filter((capability) => capability.implemented),
    [capabilities],
  )
  const responsibilities = useMemo(
    () => responsibilitiesQuery.data || [],
    [responsibilitiesQuery.data],
  )
  const coveragePlans = coveragePlansQuery.data || []
  const workTasks = useMemo(() => workItemsQuery.data || [], [workItemsQuery.data])
  const workBoards = useMemo(() => workBoardsQuery.data || [], [workBoardsQuery.data])
  const memberById = useMemo(
    () => new Map(members.map((member) => [member.id, member])),
    [members],
  )
  const teamById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams],
  )
  const responsibilityById = useMemo(
    () => new Map(responsibilities.map((item) => [item.id, item])),
    [responsibilities],
  )
  const responsibilityBySlug = useMemo(
    () => new Map(responsibilities.map((item) => [item.slug, item])),
    [responsibilities],
  )
  const functionNameById = useMemo(
    () => new Map(functions.map((item) => [item.id, item.name])),
    [functions],
  )
  const capabilityById = useMemo(
    () => new Map(capabilities.map((capability) => [capability.id, capability])),
    [capabilities],
  )
  const overviewIndex = useMemo(() => {
    const activeTeamMembershipsByUser = new Map<string, UserTeamMembership[]>()
    const activeFunctionAssignmentsByUser = new Map<string, UserFunctionAssignment[]>()
    const activeResponsibilityAssignmentsByUser = new Map<string, UserResponsibilityAssignment[]>()
    const activeTeamMembershipsByTeamId = new Map<number, UserTeamMembership[]>()
    const activeFunctionUserIdsByFunctionId = new Map<number, Set<string>>()
    const activeResponsibilityUserIdsByResponsibilityId = new Map<number, Set<string>>()
    const activeTeamMembershipByTeamUserKey = new Map<string, UserTeamMembership>()

    const push = <T,>(map: Map<string, T[]>, key: string, value: T) => {
      const list = map.get(key)
      if (list) list.push(value)
      else map.set(key, [value])
    }
    const pushTeam = (map: Map<number, UserTeamMembership[]>, key: number, value: UserTeamMembership) => {
      const list = map.get(key)
      if (list) list.push(value)
      else map.set(key, [value])
    }
    const addUserToSet = (map: Map<number, Set<string>>, key: number, userId: string) => {
      let set = map.get(key)
      if (!set) {
        set = new Set<string>()
        map.set(key, set)
      }
      set.add(userId)
    }

    for (const membership of overviewQuery.data?.team_memberships ?? []) {
      if (!membership.is_active) continue
      push(activeTeamMembershipsByUser, membership.user_id, membership)
      pushTeam(activeTeamMembershipsByTeamId, membership.team_id, membership)
      activeTeamMembershipByTeamUserKey.set(`${membership.team_id}:${membership.user_id}`, membership)
    }
    for (const assignment of overviewQuery.data?.function_assignments ?? []) {
      if (!assignment.is_active) continue
      push(activeFunctionAssignmentsByUser, assignment.user_id, assignment)
      addUserToSet(activeFunctionUserIdsByFunctionId, assignment.function_id, assignment.user_id)
    }
    for (const assignment of overviewQuery.data?.responsibility_assignments ?? []) {
      if (!assignment.is_active) continue
      push(activeResponsibilityAssignmentsByUser, assignment.user_id, assignment)
      addUserToSet(activeResponsibilityUserIdsByResponsibilityId, assignment.responsibility_id, assignment.user_id)
    }

    return {
      activeTeamMembershipsByUser,
      activeFunctionAssignmentsByUser,
      activeResponsibilityAssignmentsByUser,
      activeTeamMembershipsByTeamId,
      activeFunctionUserIdsByFunctionId,
      activeResponsibilityUserIdsByResponsibilityId,
      activeTeamMembershipByTeamUserKey,
    }
  }, [overviewQuery.data])
  const boardMemberIdsByBoardId = useMemo(() => {
    const map = new Map<number, Set<string>>()
    for (const task of workTasks) {
      if (task.board_id == null) continue
      let set = map.get(task.board_id)
      if (!set) {
        set = new Set<string>()
        map.set(task.board_id, set)
      }
      for (const assignee of task.assignees || []) set.add(assignee.id)
      if (task.owner_id) set.add(task.owner_id)
    }
    return map
  }, [workTasks])
  const todayKey = localDateKey(new Date().toISOString())
  const todayTasks = useMemo(() => workTasks
    .filter((task) => {
      if (task.archived_at) return false
      return localDateKey(task.due_date) === todayKey || localDateKey(task.start_date) === todayKey
    })
    .slice()
    .sort((a, b) => {
      const aClosed = a.status === 'done' || a.status === 'canceled'
      const bClosed = b.status === 'done' || b.status === 'canceled'
      if (aClosed !== bClosed) return aClosed ? 1 : -1
      return (a.due_date || a.start_date || '').localeCompare(b.due_date || b.start_date || '')
        || a.title.localeCompare(b.title)
    }), [workTasks, todayKey])
  const teamOptions = useMemo<TeamOption[]>(() => {
    const realTeams: TeamOption[] = teams.map((team) => {
      const memberships = overviewIndex.activeTeamMembershipsByTeamId.get(team.id) ?? []
      const seen = new Set<string>()
      const teamMembers: Member[] = []
      for (const membership of memberships) {
        if (seen.has(membership.user_id)) continue
        const member = memberById.get(membership.user_id)
        if (!member) continue
        seen.add(member.id)
        teamMembers.push(member)
      }
      return {
        key: `team-${team.id}`,
        kind: 'team',
        id: team.id,
        name: team.name,
        description: team.description,
        members: teamMembers,
      }
    })
    const channelOptions: TeamOption[] = workBoards.map((board) => {
      const memberIds = boardMemberIdsByBoardId.get(board.id) ?? new Set<string>()
      const boardMembers = Array.from(memberIds)
        .map((id) => memberById.get(id))
        .filter((member): member is Member => Boolean(member))
      return {
        key: `board-${board.id}`,
        kind: 'channel',
        id: board.id,
        name: board.name,
        description: board.description,
        members: boardMembers,
      }
    })
    return [...realTeams, ...channelOptions]
  }, [teams, overviewIndex, memberById, workBoards, boardMemberIdsByBoardId])
  const selectedTeam = teamOptions.find((team) => team.key === selectedTeamKey) || teamOptions[0]
  const managedTeam = teamOptions.find((team) => team.key === managedTeamKey && team.kind === 'team')
  const presetGroupBySlug = useMemo(
    () => new Map(RESPONSIBILITY_PRESETS.map((preset) => [slugify(preset.name), preset.group])),
    [],
  )
  const responsibilityArea = (item: OperationalResponsibility) => {
    const functionName = item.function_id ? functionNameById.get(item.function_id) : undefined
    if (functionName) return functionName
    const group = presetGroupBySlug.get(item.slug)
    return group ? responsibilityPresetGroupLabels[group] : 'Geral'
  }
  const responsibilityGroup = (item: OperationalResponsibility) => presetGroupBySlug.get(item.slug)
  const filteredResponsibilities = useMemo(() => {
    const query = responsibilitySearch.trim().toLocaleLowerCase()
    if (!query) return responsibilities
    return responsibilities.filter((item) => (
      item.name.toLocaleLowerCase().includes(query)
      || (item.description || '').toLocaleLowerCase().includes(query)
      || responsibilityArea(item).toLocaleLowerCase().includes(query)
    ))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [responsibilitySearch, responsibilities, functionNameById, presetGroupBySlug])
  const peopleWithAssignmentsCount = useMemo(() => {
    const users = new Set<string>()
    for (const assignment of overviewQuery.data?.responsibility_assignments || []) {
      if (assignment.is_active) users.add(assignment.user_id)
    }
    return users.size
  }, [overviewQuery.data?.responsibility_assignments])
  const managedResponsibility = managedResponsibilityId
    ? responsibilityById.get(managedResponsibilityId)
    : undefined
  const defaultMemberId = useMemo(() => {
    const currentMember =
      (currentUser?.db_id ? memberById.get(currentUser.db_id) : undefined)
      || (currentUser?.id ? memberById.get(currentUser.id) : undefined)
      || members.find((member) => Boolean(currentUser?.email && member.email === currentUser.email))
    return currentMember?.id || members.find((member) => member.is_active)?.id || members[0]?.id
  }, [currentUser?.db_id, currentUser?.email, currentUser?.id, memberById, members])
  const activeMemberId = selectedMemberId || defaultMemberId
  const activeMember = activeMemberId ? memberById.get(activeMemberId) : undefined
  const selectedMember = selectedMemberId ? memberById.get(selectedMemberId) : undefined
  const memberDetailId = activeTab === 'people' ? activeMemberId : undefined
  const selectedMemberAccessQuery = useUserEffectiveAccess(memberDetailId)
  const selectedMemberFunctionsQuery = useUserFunctionAssignments(memberDetailId)
  const selectedMemberTeamsQuery = useUserTeamMemberships(memberDetailId)
  const loading = membersQuery.isLoading || teamsQuery.isLoading || functionsQuery.isLoading || capabilitiesQuery.isLoading || responsibilitiesQuery.isLoading || coveragePlansQuery.isLoading
  const error = membersQuery.isError || teamsQuery.isError || functionsQuery.isError || capabilitiesQuery.isError || responsibilitiesQuery.isError || coveragePlansQuery.isError

  const activeMemberTeams = (activeMemberId ? overviewIndex.activeTeamMembershipsByUser.get(activeMemberId) : undefined) || []
  const activeMemberFunctions = (activeMemberId ? overviewIndex.activeFunctionAssignmentsByUser.get(activeMemberId) : undefined) || []
  const activeMemberPrimaryFunction = activeMemberFunctions.find((assignment) => assignment.is_primary) || activeMemberFunctions[0]
  const activeMemberPrimaryFunctionName = activeMemberPrimaryFunction
    ? functionNameById.get(activeMemberPrimaryFunction.function_id)
    : undefined
  const activeMemberResponsibilities = (activeMemberId ? overviewIndex.activeResponsibilityAssignmentsByUser.get(activeMemberId) : undefined) || []
  const activeMemberTeamNames = activeMemberTeams
    .map((membership) => teamById.get(membership.team_id)?.name)
    .filter((name): name is string => Boolean(name))
  const activeMemberSubtitle = activeMember
    ? (
      [activeMemberPrimaryFunctionName, activeMemberTeamNames[0]].filter(Boolean).join(' · ')
      || (activeMember.nickname ? `@${activeMember.nickname}` : `@${activeMember.email.split('@')[0]}`)
    )
    : ''
  const activeMemberCapabilities = useMemo(
    () => Array.from(new Set(selectedMemberAccessQuery.data?.capabilities || [])),
    [selectedMemberAccessQuery.data?.capabilities],
  )
  const activeMemberIsSelf = Boolean(activeMember && (
    (currentUser?.db_id && activeMember.id === currentUser.db_id)
    || (currentUser?.id && activeMember.id === currentUser.id)
    || (currentUser?.email && activeMember.email === currentUser.email)
  ))
  const onlineMemberCount = members.filter((member) => isUserOnline(member.id)).length
  const companyLabel = activeCompany?.name || activeCompanySlug || 'Empresa'
  const filteredMembers = useMemo(() => {
    const query = memberFilter.trim().toLocaleLowerCase()
    if (!query) return members
    return members.filter((member) => (
      (member.full_name || '').toLocaleLowerCase().includes(query)
      || (member.email || '').toLocaleLowerCase().includes(query)
      || (member.nickname || '').toLocaleLowerCase().includes(query)
    ))
  }, [memberFilter, members])

  const guidedMember = guidedDraft.memberId ? memberById.get(guidedDraft.memberId) : undefined
  const guidedTeam = guidedDraft.teamId ? teamById.get(Number(guidedDraft.teamId)) : undefined
  const guidedResponsibilities = guidedDraft.responsibilityIds
    .map((id) => responsibilityById.get(id))
    .filter((item): item is OperationalResponsibility => Boolean(item))
  const guidedPending = assignUserTeam.isPending || assignResponsibility.isPending
  const availableResponsibilityPresets = useMemo(
    () => RESPONSIBILITY_PRESETS.map((preset) => ({
      ...preset,
      capabilityIds: capabilityIdsForPreset(preset, implementedCapabilities),
    })).filter((preset) => preset.capabilityIds.length > 0),
    [implementedCapabilities],
  )
  const missingResponsibilityPresets = useMemo(() => {
    const existingSlugs = new Set(responsibilities.map((responsibility) => responsibility.slug))
    return availableResponsibilityPresets.filter((preset) => !existingSlugs.has(slugify(preset.name)))
  }, [availableResponsibilityPresets, responsibilities])
  const missingStandardTeams = useMemo(() => {
    const existingNames = new Set(teams.map((team) => normalizePersonMatch(team.name)))
    return STANDARD_TEAM_RECOMMENDATIONS.filter((team) => !existingNames.has(normalizePersonMatch(team.name)))
  }, [teams])
  const personMatrixRows = useMemo(() => PERSON_ACCESS_RECOMMENDATIONS.map((recommendation) => {
    const memberMatches = members.filter((member) => member.is_active && matchesPersonRecommendation(
      recommendation,
      [member.full_name, member.email, member.nickname],
    ))
    const teamMatches = Object.entries(recommendation.teams).map(([teamKey, teamRecommendation]) => ({
      teamKey,
      recommendation: teamRecommendation,
      candidates: teams.filter((team) => matchesTeamName(team.name, teamRecommendation.aliases)),
    }))
    const responsibilityMatches = recommendation.responsibilityPresetIds.map((presetId) => {
      const preset = RESPONSIBILITY_PRESETS.find((item) => item.id === presetId)
      return {
        presetId,
        name: preset?.name || presetId,
        responsibility: preset ? responsibilityBySlug.get(slugify(preset.name)) : undefined,
      }
    })
    return { recommendation, memberMatches, teamMatches, responsibilityMatches }
  }), [members, responsibilityBySlug, teams])
  const matrixReady = personMatrixRows.every((row) => (
    row.memberMatches.length === 1
    && row.teamMatches.every((team) => team.candidates.length === 1)
    && row.responsibilityMatches.every((responsibility) => Boolean(responsibility.responsibility))
  ))
  const matrixMissingItems = personMatrixRows.flatMap((row) => [
    ...(row.memberMatches.length !== 1 ? [`Pessoa ${row.recommendation.label} (${row.memberMatches.length ? 'nome ambíguo' : 'não encontrada'})`] : []),
    ...row.teamMatches.filter((team) => team.candidates.length !== 1).map((team) => `Equipe ${team.teamKey} para ${row.recommendation.label}`),
    ...row.responsibilityMatches.filter((responsibility) => !responsibility.responsibility).map((responsibility) => responsibility.name),
  ])

  const resetGuidedSetup = () => {
    setGuidedSetupOpen(false)
    setGuidedStep(0)
    setGuidedDraft({
      memberId: '',
      teamId: '',
      teamAuthority: 'execution',
      responsibilityIds: [],
    })
  }

  const openGuidedSetup = (memberId?: string) => {
    setGuidedStep(0)
    setGuidedDraft({
      memberId: memberId || selectedMemberId || defaultMemberId || '',
      teamId: '',
      teamAuthority: 'execution',
      responsibilityIds: [],
    })
    setGuidedSetupOpen(true)
  }

  const jumpToPerson = (memberId: string) => {
    setSelectedMemberId(memberId)
    setActiveTab('people')
    setPeopleLayout('map')
    window.setTimeout(() => {
      document.getElementById('office-layout')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 60)
  }

  const focusMemberAccess = (memberId?: string) => {
    if (!memberId) return
    setSelectedMemberId(memberId)
    setPeopleLayout('list')
    window.setTimeout(() => {
      document.getElementById('member-access-map')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)
  }

  const focusMemberDetails = (memberId: string) => {
    setSelectedMemberId(memberId)
    setPeopleLayout('list')
    window.setTimeout(() => {
      document.getElementById(`member-row-${memberId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
  }

  const openInviteDialog = () => {
    setInviteName('')
    setInviteEmail('')
    setInviteOpen(true)
  }

  const handleInviteSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!inviteName.trim() || !inviteEmail.trim()) return
    try {
      await createMember.mutateAsync({
        email: inviteEmail.trim(),
        full_name: inviteName.trim(),
      })
      toast.success('Pessoa adicionada à organização')
      setInviteOpen(false)
      setInviteName('')
      setInviteEmail('')
    } catch {
      toast.error('Não foi possível convidar a pessoa. Verifique se o e-mail já está cadastrado.')
    }
  }

  const handleGuidedNext = () => {
    if (guidedStep === 0 && !guidedDraft.memberId) {
      toast.error('Selecione uma pessoa para continuar')
      return
    }
    setGuidedStep((step) => Math.min(step + 1, guidedSteps.length - 1))
  }

  const handleGuidedApply = async () => {
    if (!guidedDraft.memberId) return
    try {
      if (guidedDraft.teamId) {
        await assignUserTeam.mutateAsync({
          userId: guidedDraft.memberId,
          team_id: Number(guidedDraft.teamId),
          membership_role: 'member',
          authority_level: guidedDraft.teamAuthority,
          reason: 'Configuração guiada',
        })
      }
      for (const responsibilityId of guidedDraft.responsibilityIds) {
        await assignResponsibility.mutateAsync({
          userId: guidedDraft.memberId,
          responsibility_id: responsibilityId,
          assignment_kind: 'permanent',
          reason: 'Configuração guiada',
        })
      }
      setSelectedMemberId(guidedDraft.memberId)
      toast.success('Configuração aplicada à pessoa')
      resetGuidedSetup()
    } catch {
      toast.error('Não foi possível concluir toda a configuração. Revise o mapa da pessoa antes de tentar novamente.')
    }
  }

  const handleCreateFunction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!functionDraft.name.trim()) return
    try {
      await createFunction.mutateAsync({
        name: functionDraft.name.trim(),
        slug: slugify(functionDraft.name),
      })
      toast.success('Função criada')
      setFunctionDraft({ name: '' })
      setFunctionFormOpen(false)
    } catch {
      toast.error('Não foi possível criar a função')
    }
  }

  const handleCreateResponsibility = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!responsibilityDraft.name.trim()) return
    try {
      await createResponsibility.mutateAsync({
        name: responsibilityDraft.name.trim(),
        slug: slugify(responsibilityDraft.name),
        function_id: responsibilityDraft.function_id ? Number(responsibilityDraft.function_id) : undefined,
        default_scope: 'company',
        is_sensitive: responsibilityDraft.capability_ids.some((id) => capabilityById.get(id)?.is_sensitive),
        capability_ids: responsibilityDraft.capability_ids,
      })
      toast.success('Responsabilidade criada')
      setResponsibilityDraft({ name: '', function_id: '', capability_ids: [] })
      setSelectedResponsibilityPresetId(undefined)
      setResponsibilityFormOpen(false)
    } catch {
      toast.error('Não foi possível criar a responsabilidade')
    }
  }

  const handleCreateRecommendedCatalog = async () => {
    if (!missingResponsibilityPresets.length) return
    setRecommendedCatalogPending(true)
    let created = 0
    try {
      for (const preset of missingResponsibilityPresets) {
        await createResponsibility.mutateAsync({
          name: preset.name,
          slug: slugify(preset.name),
          default_scope: 'company',
          is_sensitive: preset.capabilityIds.some((id) => capabilityById.get(id)?.is_sensitive),
          capability_ids: preset.capabilityIds,
        })
        created += 1
      }
      toast.success(`${created} responsabilidades recomendadas foram criadas`)
    } catch {
      toast.error(created > 0
        ? `${created} responsabilidades foram criadas antes da interrupção. Tente novamente para concluir.`
        : 'Não foi possível criar o catálogo recomendado')
    } finally {
      setRecommendedCatalogPending(false)
    }
  }

  const handleCreateStandardTeams = async () => {
    if (!missingStandardTeams.length || createTeam.isPending) return
    let created = 0
    try {
      for (const team of missingStandardTeams) {
        await createTeam.mutateAsync({ name: team.name, description: team.description })
        created += 1
      }
      toast.success(`${created} equipes padrão foram criadas`)
    } catch {
      toast.error(created > 0
        ? `${created} equipes foram criadas antes da interrupção. Tente novamente para concluir.`
        : 'Não foi possível criar as equipes padrão')
    }
  }

  const handleApplyPeopleMatrix = async () => {
    if (!matrixReady || matrixApplyPending) return
    setMatrixApplyPending(true)
    let applied = 0
    try {
      for (const row of personMatrixRows) {
        const member = row.memberMatches[0]
        if (!member) continue
        for (const team of row.teamMatches) {
          const targetTeam = team.candidates[0]
          if (!targetTeam) continue
          await assignUserTeam.mutateAsync({
            userId: member.id,
            team_id: targetTeam.id,
            membership_role: 'member',
            authority_level: team.recommendation.authority,
            reason: 'Matriz operacional validada',
          })
          applied += 1
        }
        for (const responsibility of row.responsibilityMatches) {
          if (!responsibility.responsibility) continue
          await assignResponsibility.mutateAsync({
            userId: member.id,
            responsibility_id: responsibility.responsibility.id,
            assignment_kind: 'permanent',
            reason: 'Matriz operacional validada',
          })
          applied += 1
        }
      }
      toast.success(`${applied} atribuições da matriz foram aplicadas`)
    } catch {
      toast.error(applied > 0
        ? `${applied} atribuições foram aplicadas antes da interrupção. Revise a matriz e tente novamente.`
        : 'Não foi possível aplicar a matriz operacional')
    } finally {
      setMatrixApplyPending(false)
    }
  }

  const handleAssignUserFunction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedMemberId || !functionAssignmentDraft.function_id) return
    try {
      await assignUserFunction.mutateAsync({
        userId: selectedMemberId,
        function_id: Number(functionAssignmentDraft.function_id),
        is_primary: functionAssignmentDraft.is_primary,
        reason: functionAssignmentDraft.reason || undefined,
      })
      toast.success('Função profissional vinculada')
      setFunctionAssignmentDraft({ function_id: '', is_primary: false, reason: '' })
    } catch {
      toast.error('Não foi possível vincular a função profissional')
    }
  }

  const handleAssignUserTeam = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedMemberId || !teamAssignmentDraft.team_id) return
    try {
      await assignUserTeam.mutateAsync({
        userId: selectedMemberId,
        team_id: Number(teamAssignmentDraft.team_id),
        membership_role: 'member',
        authority_level: teamAssignmentDraft.authority_level,
        reason: teamAssignmentDraft.reason || undefined,
      })
      toast.success('Pessoa vinculada à equipe')
      setTeamAssignmentDraft({ team_id: '', authority_level: 'execution', reason: '' })
    } catch {
      toast.error('Não foi possível vincular a equipe')
    }
  }

  const handleRemoveUserTeam = async (teamId: number) => {
    if (!selectedMemberId) return
    try {
      await removeUserTeam.mutateAsync({ userId: selectedMemberId, teamId })
      toast.success('Vínculo de equipe removido')
    } catch {
      toast.error('Não foi possível remover o vínculo')
    }
  }

  const handleAssignResponsibility = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedMemberId || !responsibilityAssignmentDraft.responsibility_id) return
    if (responsibilityAssignmentDraft.assignment_kind === 'temporary' && !responsibilityAssignmentDraft.ends_at) {
      toast.error('A atribuição temporária precisa de uma data de fim')
      return
    }
    try {
      await assignResponsibility.mutateAsync({
        userId: selectedMemberId,
        responsibility_id: Number(responsibilityAssignmentDraft.responsibility_id),
        assignment_kind: responsibilityAssignmentDraft.assignment_kind,
        starts_at: toIsoOrUndefined(responsibilityAssignmentDraft.starts_at),
        ends_at: toIsoOrUndefined(responsibilityAssignmentDraft.ends_at),
        reason: responsibilityAssignmentDraft.reason || undefined,
      })
      toast.success('Responsabilidade atribuída')
      setResponsibilityAssignmentDraft({ responsibility_id: '', assignment_kind: 'permanent', starts_at: '', ends_at: '', reason: '' })
    } catch {
      toast.error('Não foi possível atribuir a responsabilidade')
    }
  }

  const handleCreateCoverage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (
      !coverageDraft.absent_user_id
      || !coverageDraft.target_user_id
      || !coverageDraft.responsibility_id
      || !coverageDraft.starts_at
      || !coverageDraft.ends_at
    ) {
      toast.error('Selecione responsável, quem cobre, responsabilidade e período')
      return
    }
    if (coverageDraft.absent_user_id === coverageDraft.target_user_id) {
      toast.error('Escolha outra pessoa para cobrir a atividade')
      return
    }
    const startsAt = toIsoOrUndefined(coverageDraft.starts_at)
    const endsAt = toIsoOrUndefined(coverageDraft.ends_at)
    if (!startsAt || !endsAt || new Date(endsAt) <= new Date(startsAt)) {
      toast.error('O fim da cobertura deve ser posterior ao início')
      return
    }
    try {
      await createCoverage.mutateAsync({
        absent_user_id: coverageDraft.absent_user_id,
        starts_at: startsAt,
        ends_at: endsAt,
        reason: coverageDraft.reason || undefined,
        assignments: [{
          responsibility_id: Number(coverageDraft.responsibility_id),
          target_user_id: coverageDraft.target_user_id,
          mode: 'share',
        }],
      })
      toast.success('Cobertura temporária registrada')
      setCoverageDraft({
        absent_user_id: '',
        target_user_id: '',
        responsibility_id: '',
        starts_at: '',
        ends_at: '',
        reason: '',
      })
    } catch {
      toast.error('Não foi possível criar a cobertura')
    }
  }

  const handleActivateCoverage = async (coverageId: number) => {
    try {
      await activateCoverage.mutateAsync(coverageId)
      toast.success('Cobertura ativada')
    } catch {
      toast.error('Não foi possível ativar a cobertura')
    }
  }

  const handleCancelCoverage = async (coverageId: number) => {
    try {
      await cancelCoverage.mutateAsync(coverageId)
      toast.success('Cobertura encerrada')
    } catch {
      toast.error('Não foi possível encerrar a cobertura')
    }
  }

  const handleAddTeamMember = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!managedTeam || !teamMemberDraft.userId) return
    try {
      await assignUserTeam.mutateAsync({
        userId: teamMemberDraft.userId,
        team_id: managedTeam.id,
        membership_role: 'member',
        authority_level: teamMemberDraft.authority_level,
        reason: 'Gestão de equipes',
      })
      toast.success('Pessoa vinculada à equipe')
      setTeamMemberDraft({ userId: '', authority_level: 'execution' })
    } catch {
      toast.error('Não foi possível vincular a pessoa à equipe')
    }
  }

  const handleRemoveManagedTeamMember = async (userId: string, teamId: number) => {
    try {
      await removeUserTeam.mutateAsync({ userId, teamId })
      toast.success('Vínculo de equipe removido')
    } catch {
      toast.error('Não foi possível remover o vínculo')
    }
  }

  const handleCatalogAssignResponsibility = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!managedResponsibility || !responsibilityAssignUserId) return
    try {
      await assignResponsibility.mutateAsync({
        userId: responsibilityAssignUserId,
        responsibility_id: managedResponsibility.id,
        assignment_kind: 'permanent',
        reason: responsibilityAssignReason.trim() || undefined,
      })
      toast.success('Responsabilidade atribuída')
      setResponsibilityAssignUserId('')
      setResponsibilityAssignReason('')
    } catch {
      toast.error('Não foi possível atribuir a responsabilidade')
    }
  }

  const managedResponsibilityAssignedSet = managedResponsibility
    ? overviewIndex.activeResponsibilityUserIdsByResponsibilityId.get(managedResponsibility.id) ?? new Set<string>()
    : new Set<string>()
  const managedResponsibilityAssignedMembers = members.filter((member) => managedResponsibilityAssignedSet.has(member.id))
  const coverageAbsentMember = coverageDraft.absent_user_id ? memberById.get(coverageDraft.absent_user_id) : undefined
  const coverageTargetMember = coverageDraft.target_user_id ? memberById.get(coverageDraft.target_user_id) : undefined
  const coverageResponsibility = coverageDraft.responsibility_id
    ? responsibilityById.get(Number(coverageDraft.responsibility_id))
    : undefined
  const managedTeamMemberIds = new Set((managedTeam?.members || []).map((member) => member.id))
  const orbitMembers = (selectedTeam?.members || []).slice(0, 8)
  const orbitPositions = orbitMembers.map((member, index) => {
    const angle = (index / orbitMembers.length) * Math.PI * 2 - Math.PI / 2
    return {
      member,
      x: 50 + 36 * Math.cos(angle),
      y: 50 + 37 * Math.sin(angle),
    }
  })

  if (loading) {
    return <div className="flex min-h-64 items-center justify-center"><Spinner size="lg" variant="muted" /></div>
  }

  if (error) {
    return (
      <Card className="rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs">
        <CardContent className="flex min-h-48 flex-col items-center justify-center gap-2 text-center">
          <ShieldCheck className="size-7 text-amber-600 dark:text-amber-400" />
          <p className="font-semibold">Não foi possível carregar a organização</p>
          <p className="max-w-md text-xs text-[var(--aurora-muted)]">Verifique sua permissão de Configuração ou aplique a migração do módulo de organização.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className={cn('space-y-5', mobile.root, mobile.peopleRoot)}>
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as typeof activeTab)}
        className="space-y-5"
      >
        <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aurora-line)]', mobile.peopleTabsBar)}>
          <div
            role="tablist"
            aria-label="Pessoas e acessos"
            className={cn('no-scrollbar flex items-center gap-[clamp(18px,2.7cqw,40px)] overflow-x-auto overscroll-x-contain', mobile.peopleTablist)}
          >
            {([
              { id: 'people' as const, label: 'Pessoas', icon: Users },
              { id: 'teams' as const, label: 'Equipes', icon: Network },
              { id: 'responsibilities' as const, label: 'Responsabilidades', icon: KeyRound },
              { id: 'coverage' as const, label: 'Coberturas', icon: CalendarSync },
            ]).map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`organization-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    `relative inline-flex h-[54px] flex-none cursor-pointer items-center gap-2 whitespace-nowrap px-0.5 text-[13.5px] font-medium tracking-[-0.01em] transition-[color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97] focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--aurora-purple)]`,
                    active
                      ? 'font-semibold text-[var(--aurora-deep)]'
                      : 'text-[var(--aurora-muted)] hover:text-[var(--aurora-deep)]',
                    mobile.peopleTab,
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-px h-0.5 origin-left rounded-[3px] bg-[var(--aurora-purple)] motion-safe:animate-tab-indicator"
                    />
                  )}
                </button>
              )
            })}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={cn('mb-2 text-xs', auroraOutlineButtonClass, mobile.guidedButton)}
            onClick={() => openGuidedSetup()}
          >
            <SlidersHorizontal className="size-3.5" /> Configuração guiada
          </Button>
        </div>

      {guidedSetupOpen && (
        <Card className="overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs motion-safe:animate-slide-up">
          <CardHeader className="border-b border-[var(--aurora-line)] bg-[var(--aurora-tint)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="size-4 text-[var(--aurora-purple)]" /> Configuração guiada</CardTitle>
                <CardDescription className="mt-1">Atribua o contexto de uma pessoa em poucos passos. Todas as etapas, exceto a pessoa, são opcionais.</CardDescription>
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-8" onClick={resetGuidedSetup} aria-label="Fechar configuração guiada"><X className="size-4" /></Button>
            </div>
            <div className={cn('grid gap-2 pt-3 sm:grid-cols-3', mobile.guidedSteps)}>
              {guidedSteps.map((step, index) => {
                const Icon = step.icon
                const active = guidedStep === index
                const complete = guidedStep > index
                return (
                  <div key={step.label} className={cn(`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition-[background-color,border-color,color,transform] duration-300 ${PARETO_EASE_CLASS}`, active && 'scale-[1.01] border-[var(--aurora-line)] bg-[var(--aurora-tint)] text-[var(--aurora-purple)] font-medium', complete && 'border-[var(--aurora-line)] bg-[var(--aurora-mint)] text-[var(--aurora-green)]', !active && !complete && 'border-[var(--aurora-line)] text-[var(--aurora-muted)]')}>
                    {complete ? <CheckCircle2 className="size-3.5 shrink-0 motion-safe:animate-pop-in" /> : <Icon className="size-3.5 shrink-0" />}
                    <span className="truncate">{step.label}</span>
                  </div>
                )
              })}
            </div>
          </CardHeader>
          <CardContent className="space-y-5 p-4 sm:p-6">
            {guidedStep === 0 && (
              <div className="grid gap-4 sm:grid-cols-2 motion-safe:animate-enter-smooth">
                <div className="space-y-2">
                  <Label htmlFor="guided-member">Pessoa</Label>
                  <Select
                    value={guidedDraft.memberId || '__none__'}
                    onValueChange={(value) => setGuidedDraft((draft) => ({ ...draft, memberId: value === '__none__' ? '' : value }))}
                  >
                    <SelectTrigger id="guided-member" className="h-8 w-full text-xs">
                      <SelectValue placeholder="Selecione uma pessoa" />
                    </SelectTrigger>
                    <SelectContent className={mobile.selectContent}>
                      <SelectItem value="__none__" className="text-xs">Selecione uma pessoa</SelectItem>
                      {members.filter((member) => member.is_active).map((member) => (
                        <SelectItem key={member.id} value={member.id} className="text-xs">
                          {member.full_name || member.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-[var(--aurora-muted)]">A configuração será aplicada somente a esta pessoa.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="guided-team">Equipe <span className="font-normal text-[var(--aurora-muted)]">(opcional)</span></Label>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px]">
                    <Select
                      value={guidedDraft.teamId || '__none__'}
                      onValueChange={(value) => setGuidedDraft((draft) => ({ ...draft, teamId: value === '__none__' ? '' : value }))}
                    >
                      <SelectTrigger id="guided-team" className="h-8 w-full text-xs">
                        <SelectValue placeholder="Sem equipe agora" />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        <SelectItem value="__none__" className="text-xs">Sem equipe agora</SelectItem>
                        {teams.map((team) => (
                          <SelectItem key={team.id} value={String(team.id)} className="text-xs">
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={guidedDraft.teamAuthority}
                      onValueChange={(value) => setGuidedDraft((draft) => ({ ...draft, teamAuthority: value as GuidedSetupDraft['teamAuthority'] }))}
                      disabled={!guidedDraft.teamId}
                    >
                      <SelectTrigger aria-label="Função no time" className="h-8 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        {Object.entries(authorityLevelLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value} className="text-xs">
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-[11px] text-[var(--aurora-muted)]">A função no time define os poderes de fluxo. As responsabilidades definem o que pode ser executado.</p>
                </div>
              </div>
            )}

            {guidedStep === 1 && (
              <div className="space-y-4 motion-safe:animate-enter-smooth">
                <div><p className="text-sm font-semibold">Quais atividades essa pessoa executa?</p><p className="mt-1 text-xs text-[var(--aurora-muted)]">Selecione uma ou mais responsabilidades. Elas serão atribuídas como permanentes; coberturas temporárias continuam na aba “Coberturas”.</p></div>
                {responsibilities.length > 0 ? <div className="grid gap-2 sm:grid-cols-2">{responsibilities.filter((item) => item.is_active).map((item) => <label key={item.id} className={cn(`flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--aurora-line)] p-3 text-xs transition-[background-color,border-color,transform] duration-200 ${PARETO_EASE_CLASS} hover:bg-[var(--aurora-hover)] active:scale-[0.995]`, guidedDraft.responsibilityIds.includes(item.id) && 'bg-[var(--aurora-tint)]')}><Checkbox checked={guidedDraft.responsibilityIds.includes(item.id)} onCheckedChange={(value) => setGuidedDraft((draft) => ({ ...draft, responsibilityIds: value === true ? [...new Set([...draft.responsibilityIds, item.id])] : draft.responsibilityIds.filter((id) => id !== item.id) }))} /><span><span className="block font-medium">{item.name}</span><span className="mt-1 block text-[11px] text-[var(--aurora-muted)]">{item.description || 'Sem descrição'}</span></span></label>)}</div> : <p className="rounded-lg border border-dashed border-[var(--aurora-line)] p-3 text-xs text-[var(--aurora-muted)]">Nenhuma responsabilidade foi criada no catálogo. Você pode pular esta etapa e criar uma na aba “Responsabilidades”.</p>}
              </div>
            )}

            {guidedStep === 2 && (
              <div className="space-y-4 motion-safe:animate-enter-smooth">
                <div><p className="text-sm font-semibold">Confira antes de aplicar</p><p className="mt-1 text-xs text-[var(--aurora-muted)]">Nada será alterado até você clicar em “Aplicar configuração”.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3 text-xs"><p className="font-semibold">Pessoa</p><p className="mt-1 text-[var(--aurora-muted)]">{guidedMember?.full_name || guidedMember?.email || '—'}</p><p className="mt-2 font-semibold">Equipe</p><p className="mt-1 text-[var(--aurora-muted)]">{guidedTeam ? `${guidedTeam.name} · ${authorityLevelLabels[guidedDraft.teamAuthority]}` : 'Nenhuma alteração'}</p></div>
                  <div className="rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3 text-xs"><p className="font-semibold">Função no time</p><p className="mt-1 text-[var(--aurora-muted)]">{guidedTeam ? authorityLevelLabels[guidedDraft.teamAuthority] : 'Nenhuma alteração'}</p><p className="mt-2 font-semibold">Próximo passo</p><p className="mt-1 text-[var(--aurora-muted)]">A pessoa executará somente as responsabilidades selecionadas.</p></div>
                </div>
                <div className="rounded-lg border border-[var(--aurora-line)] p-3 text-xs"><p className="font-semibold">Responsabilidades (<span className="font-mono tabular-nums">{guidedResponsibilities.length}</span>)</p>{guidedResponsibilities.length ? <div className="mt-2 flex flex-wrap gap-1.5">{guidedResponsibilities.map((item) => <Badge key={item.id} variant="secondary">{item.name}</Badge>)}</div> : <p className="mt-1 text-[var(--aurora-muted)]">Nenhuma alteração</p>}</div>
                <p className="text-[11px] text-[var(--aurora-muted)]">A função define o nível de autoridade dentro da equipe. As responsabilidades definem o que a pessoa pode executar.</p>
              </div>
            )}

            <div className={cn('flex items-center justify-between border-t border-[var(--aurora-line)] pt-4', mobile.guidedFooter)}>
              <Button type="button" variant="ghost" size="sm" className={`gap-1.5 ${tactilePressClass}`} onClick={() => setGuidedStep((step) => Math.max(step - 1, 0))} disabled={guidedStep === 0 || guidedPending}><ArrowLeft className="size-3.5" /> Voltar</Button>
              {guidedStep === guidedSteps.length - 1 ? <Button type="button" size="sm" className={`gap-1.5 ${tactilePressClass}`} onClick={handleGuidedApply} disabled={guidedPending || !guidedDraft.memberId}>{guidedPending ? <Spinner size="sm" variant="current" className="motion-safe:animate-pop-in" /> : <CheckCircle2 className="size-3.5" />} Aplicar configuração</Button> : <Button type="button" size="sm" className={`gap-1.5 ${tactilePressClass}`} onClick={handleGuidedNext} disabled={guidedPending}>{guidedStep === 0 && !guidedDraft.memberId ? 'Selecione uma pessoa' : 'Continuar'} <ArrowRight className="size-3.5" /></Button>}
            </div>
          </CardContent>
        </Card>
      )}

        <TabsContent value="people" id="organization-tab-people" className="space-y-5 motion-safe:animate-enter-smooth">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[clamp(22px,2.3vw,30px)] font-semibold leading-tight tracking-[-0.04em] text-[var(--aurora-ink)]">
                  {peopleLayout === 'map' ? 'Escritório virtual' : 'Diretório'}
                </h2>
                <span
                  className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[var(--aurora-neutral)] px-2 font-mono text-[11px] font-semibold tabular-nums text-[var(--aurora-muted)]"
                  aria-label={`${members.length} membros`}
                >
                  {members.length}
                </span>
                {onlineMemberCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--aurora-muted)]">
                    <span className="size-1.5 rounded-full bg-[var(--aurora-green)]" />
                    {onlineMemberCount} online
                  </span>
                )}
              </div>
              <p className="mt-1 max-w-2xl text-xs text-[var(--aurora-muted)]">
                {peopleLayout === 'map'
                  ? 'As mesas ilustram as pessoas da empresa e não indicam presença. Selecione alguém para ver acessos e responsabilidades.'
                  : `Busque, convide e configure equipes, funções e permissões de ${companyLabel}.`}
              </p>
            </div>
            <div className={cn('flex flex-wrap items-center gap-2', mobile.peopleToolbar)}>
              {peopleLayout === 'list' && (
                <SearchInput
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                  onClear={() => setMemberFilter('')}
                  placeholder="Buscar pessoa..."
                  aria-label="Buscar pessoa"
                  size="sm"
                  wrapperClassName="w-full sm:w-48"
                />
              )}
              <div
                role="tablist"
                aria-label="Visualização de pessoas"
                className={cn('inline-flex h-8 items-center rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-neutral)] p-0.5', mobile.viewToggle)}
              >
                {([
                  { id: 'map' as const, label: 'Escritório', icon: MapIcon },
                  { id: 'list' as const, label: 'Lista', icon: ListIcon },
                ]).map((option) => {
                  const Icon = option.icon
                  const active = peopleLayout === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPeopleLayout(option.id)}
                      className={cn(
                        `inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-[background-color,color,box-shadow,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--aurora-purple)_40%,transparent)]`,
                        active
                          ? 'bg-[var(--aurora-canvas)] text-[var(--aurora-ink)] shadow-xs'
                          : 'text-[var(--aurora-muted)] hover:text-[var(--aurora-ink)]',
                      )}
                    >
                      <Icon className="size-3.5" />
                      {option.label}
                    </button>
                  )
                })}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={cn('text-xs', auroraOutlineButtonClass)}
                onClick={openInviteDialog}
              >
                <UserPlus className="size-3.5" /> Convidar pessoa
              </Button>
              <Button
                type="button"
                size="sm"
                className={cn('text-xs', auroraPrimaryButtonClass)}
                onClick={() => focusMemberAccess(activeMemberId)}
                disabled={!activeMemberId}
              >
                <KeyRound className="size-3.5" /> Acessos
              </Button>
            </div>
          </div>

          {peopleLayout === 'map' ? (
            <>
            <div id="office-layout" className={cn('grid scroll-mt-6 items-start gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(289px,1fr)] lg:items-center', mobile.officeLayout)}>
              <VirtualOfficeSvg
                members={members.map((member) => ({
                  id: member.id,
                  name: member.full_name || member.email,
                  avatarUrl: member.avatar_base64,
                  online: isUserOnline(member.id),
                }))}
                selectedMemberId={activeMemberId}
                onSelectMember={(memberId) => setSelectedMemberId(memberId)}
              />

              <aside className={cn('min-w-0 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-4 shadow-xs lg:p-5', mobile.memberAside)}>
                {activeMember ? (
                  <div key={activeMember.id} className="space-y-4 motion-safe:animate-enter-smooth">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <PersonAvatar
                        name={activeMember.full_name}
                        email={activeMember.email}
                        avatarUrl={activeMember.avatar_base64}
                        online={isUserOnline(activeMember.id)}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h3 className={cn('truncate text-[clamp(19px,2vw,24px)] font-semibold leading-tight tracking-[-0.03em] text-[var(--aurora-ink)]', mobile.personName)}>
                          {activeMember.full_name || activeMember.email}
                        </h3>
                        <p className={cn('mt-1 truncate text-xs text-[var(--aurora-muted)]', mobile.personMeta)}>
                          {activeMemberIsSelf ? 'Você · ' : ''}
                          {activeMemberSubtitle}
                        </p>
                      </div>
                    </div>

                    <div className={cn('flex flex-wrap items-center gap-2', mobile.memberActions)}>
                      {activeMemberIsSelf ? (
                        <Button asChild size="sm" className={cn('text-xs', auroraPrimaryButtonClass)}>
                          <Link href="/configuracoes?tab=perfil">
                            <UserRound className="size-3.5" /> Meu perfil
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className={cn('text-xs', auroraPrimaryButtonClass)}
                          onClick={() => focusMemberDetails(activeMember.id)}
                        >
                          <UserRound className="size-3.5" /> Ver detalhes
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className={cn('text-xs', auroraOutlineButtonClass)}
                        onClick={() => focusMemberAccess(activeMember.id)}
                      >
                        <KeyRound className="size-3.5" /> Acessos
                      </Button>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-[var(--aurora-muted)]">Equipes e áreas</p>
                      {activeMemberTeams.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeMemberTeams.map((membership) => {
                            const team = teamById.get(membership.team_id)
                            const authority = authorityLevelLabels[membership.authority_level || 'execution']
                            return (
                              <span key={membership.id} className={officePillClass}>
                                <Users className="size-3 shrink-0 text-[var(--aurora-muted)]" />
                                <span className="truncate">{team?.name || `Equipe #${membership.team_id}`}</span>
                                <span className="text-[var(--aurora-muted)]">· {authority}</span>
                              </span>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--aurora-soft)]">Sem equipe vinculada</p>
                      )}
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-[var(--aurora-muted)]">Responsabilidades</p>
                      {activeMemberResponsibilities.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeMemberResponsibilities.map((assignment) => {
                            const responsibility = responsibilityById.get(assignment.responsibility_id)
                            return (
                              <span key={assignment.id} className={officePillClass} title={responsibility?.name}>
                                <GitBranch className="size-3 shrink-0 text-[var(--aurora-muted)]" />
                                <span className="max-w-[170px] truncate">
                                  {responsibility?.name || `Responsabilidade #${assignment.responsibility_id}`}
                                </span>
                              </span>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--aurora-soft)]">Nenhuma responsabilidade ativa</p>
                      )}
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-[var(--aurora-muted)]">Permissões efetivas</p>
                      {selectedMemberAccessQuery.isLoading ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--aurora-muted)]">
                          <Spinner size="sm" variant="muted" /> Calculando...
                        </span>
                      ) : selectedMemberAccessQuery.isError ? (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400">Não foi possível calcular os acessos desta pessoa.</p>
                      ) : activeMemberCapabilities.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activeMemberCapabilities.slice(0, 5).map((capability) => (
                            <span
                              key={capability}
                              className={officePillClass}
                              title={capabilityDisplayName(capability)}
                            >
                              <LockKeyhole className="size-3 shrink-0 text-[var(--aurora-muted)]" />
                              <span className="max-w-[180px] truncate">{capabilityDisplayName(capability)}</span>
                            </span>
                          ))}
                          {activeMemberCapabilities.length > 5 && (
                            <span className={officePillClass}>+{activeMemberCapabilities.length - 5}</span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--aurora-soft)]">Nenhuma capacidade atribuída</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--aurora-line)] pt-3">
                      <button
                        type="button"
                        onClick={() => openGuidedSetup(activeMember.id)}
                        className={cn('inline-flex items-center gap-1 rounded text-[11px] font-medium text-[var(--aurora-purple)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:underline active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--aurora-purple)_40%,transparent)]', mobile.asideLink)}
                      >
                        <SlidersHorizontal className="size-3" /> Configuração guiada
                      </button>
                      <button
                        type="button"
                        onClick={() => focusMemberDetails(activeMember.id)}
                        className={cn('group/aside inline-flex items-center gap-1 rounded text-[11px] text-[var(--aurora-muted)] transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[var(--aurora-ink)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--aurora-purple)_40%,transparent)]', mobile.asideLink)}
                      >
                        Ver no diretório <ArrowRight className="size-3 transition-transform duration-300 group-hover/aside:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <p className="text-sm font-semibold text-[var(--aurora-ink)]">Ninguém no escritório ainda</p>
                    <p className="mt-1 text-xs text-[var(--aurora-muted)]">Use “Convidar pessoa” para adicionar alguém à organização.</p>
                  </div>
                )}
              </aside>
            </div>

            <section className="border-t border-[var(--aurora-line)] pt-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-lg font-semibold tracking-[-0.03em] text-[var(--aurora-ink)]">Agenda da equipe</h2>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">{todayTasks.length}</span>
                </div>
                <Link
                  href="/tarefas?tab=calendario"
                  className={cn(`group/cal inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--aurora-deep)] transition-[background-color,color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97] hover:bg-[var(--aurora-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`, mobile.touchLink)}
                >
                  <CalendarDays className="size-3.5" /> Calendário <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover/cal:translate-x-0.5 group-hover/cal:-translate-y-0.5" />
                </Link>
              </div>

              {workItemsQuery.isLoading ? (
                <div className="flex items-center gap-2 py-5 text-xs text-[var(--aurora-muted)]">
                  <Spinner size="sm" variant="muted" /> Carregando agenda de hoje...
                </div>
              ) : workItemsQuery.isError ? (
                <p className="py-5 text-xs text-amber-600 dark:text-amber-400">Não foi possível carregar a agenda de hoje.</p>
              ) : todayTasks.length === 0 ? (
                <div className="mt-2 rounded-xl border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-4 py-5">
                  <p className="text-xs font-medium text-[var(--aurora-ink)]">Nenhuma atividade agendada para hoje.</p>
                  <p className="mt-1 text-[11px] text-[var(--aurora-muted)]">As tarefas com prazo para hoje aparecem aqui conforme forem planejadas no calendário.</p>
                </div>
              ) : (
                <div className="mt-2 divide-y divide-[var(--aurora-line)]">
                  {todayTasks.map((task, index) => {
                    const owner = task.assignees?.[0]
                    const ownerMember = (owner ? memberById.get(owner.id) : undefined)
                      || (task.owner_id ? memberById.get(task.owner_id) : undefined)
                    const timeValue = task.due_date ? taskTimeLabel(task.due_date) : taskTimeLabel(task.start_date)
                    const done = task.status === 'done'
                    const sectorLabel = task.project
                      || (task.status === 'done' ? 'Concluída' : task.status === 'canceled' ? 'Cancelada' : task.status === 'in_progress' ? 'Em andamento' : 'Planejada')
                    return (
                      <div
                        key={task.id}
                        style={{ animationDelay: `${index * 50}ms` }}
                        className={cn('grid min-h-[54px] grid-cols-1 items-center gap-x-3 gap-y-1.5 py-2.5 motion-safe:animate-enter-smooth sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)_auto]', mobile.agendaRow)}
                      >
                        <div className="min-w-0">
                          {ownerMember ? (
                            <button
                              type="button"
                              onClick={() => jumpToPerson(ownerMember.id)}
                              className={cn(`flex min-w-0 items-center gap-2 rounded text-left text-[13px] font-medium text-[var(--aurora-ink)] transition-colors duration-200 ${PARETO_EASE_CLASS} hover:text-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`)}
                              title={`Ver ${ownerMember.full_name || ownerMember.email} no escritório`}
                            >
                              <PersonAvatar
                                name={ownerMember.full_name}
                                email={ownerMember.email}
                                avatarUrl={ownerMember.avatar_base64}
                                online={isUserOnline(ownerMember.id)}
                                size="sm"
                              />
                              <span className="truncate">{ownerMember.full_name || ownerMember.email}</span>
                            </button>
                          ) : (
                            <span className="flex items-center gap-2 text-[13px] text-[var(--aurora-muted)]">
                              <UserRound className="size-4" /> Equipe
                            </span>
                          )}
                        </div>
                        <Link
                          href="/tarefas?tab=calendario"
                          className={cn(`group/agenda flex min-w-0 items-center gap-2.5 rounded text-[13px] text-[var(--aurora-ink)] transition-colors duration-200 ${PARETO_EASE_CLASS} hover:text-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`)}
                        >
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium tabular-nums text-[var(--aurora-deep)]">
                            {done ? <CheckCircle2 className="size-4 text-[var(--aurora-green)]" /> : <Clock3 className="size-4" />}
                            {timeValue}
                          </span>
                          <b className={cn('truncate font-medium', done && 'text-[var(--aurora-muted)] line-through')}>{task.title}</b>
                        </Link>
                        <span className="truncate text-xs text-[var(--aurora-muted)] sm:text-right">{sectorLabel}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
            </>
          ) : (
            <div className="space-y-4">
              <Card className={cn('overflow-hidden', auroraCardClass)}>
                <CardContent className="p-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--aurora-ink)]">Pessoas da empresa</p>
                      <p className="mt-0.5 text-[11px] text-[var(--aurora-muted)]">
                        Selecione uma pessoa para configurar equipes, funções, responsabilidades e inspecionar o acesso efetivo.
                      </p>
                    </div>
                    <Badge variant="secondary" className="font-mono tabular-nums">
                      {filteredMembers.length} de {members.length}
                    </Badge>
                  </div>

                  {members.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[var(--aurora-muted)]">
                      Nenhuma pessoa cadastrada. Use “Convidar pessoa” para começar.
                    </div>
                  ) : filteredMembers.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[var(--aurora-muted)]">
                      Nenhuma pessoa encontrada para esta busca.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--aurora-line)]">
                      {filteredMembers.map((member, index) => {
                        const selected = selectedMemberId === member.id
                        const memberTeams = overviewIndex.activeTeamMembershipsByUser.get(member.id) ?? []
                        const memberFunctions = overviewIndex.activeFunctionAssignmentsByUser.get(member.id) ?? []
                        const memberPrimaryFunction = memberFunctions.find((assignment) => assignment.is_primary) || memberFunctions[0]
                        const primaryFunctionName = memberPrimaryFunction
                          ? functionNameById.get(memberPrimaryFunction.function_id) ?? null
                          : null
                        const memberResps = overviewIndex.activeResponsibilityAssignmentsByUser.get(member.id) ?? []

                        return (
                          <div
                            key={member.id}
                            id={`member-row-${member.id}`}
                            style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
                            className={cn(
                              `flex scroll-mt-6 flex-col gap-3 px-4 py-3.5 motion-safe:animate-enter-smooth transition-[background-color] duration-200 ${PARETO_EASE_CLASS} sm:flex-row sm:items-center sm:gap-4`,
                              selected ? 'bg-[var(--aurora-tint)]' : 'hover:bg-[var(--aurora-hover)]',
                              mobile.memberRow,
                            )}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <PersonAvatar
                                name={member.full_name}
                                email={member.email}
                                avatarUrl={member.avatar_base64}
                                online={isUserOnline(member.id)}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className={cn('truncate text-xs font-semibold text-[var(--aurora-ink)]', mobile.memberRowName)}>
                                    {member.full_name || member.email}
                                  </p>
                                  {primaryFunctionName && (
                                    <span className="inline-flex h-4 items-center rounded-md bg-[var(--aurora-neutral)] px-1.5 text-[10px] font-medium text-[var(--aurora-ink)]">
                                      {primaryFunctionName}
                                    </span>
                                  )}
                                  <StatusBadge size="xs" status={isUserOnline(member.id) ? "online" : "neutral"}>
                                    {isUserOnline(member.id) ? "Online" : "Offline"}
                                  </StatusBadge>
                                  {!member.is_active && (
                                    <StatusBadge size="xs" status="neutral">Inativa</StatusBadge>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="mr-1 truncate text-[11px] text-[var(--aurora-muted)]">
                                    @{member.nickname || member.email.split('@')[0]}
                                  </span>
                                  {memberTeams.map((membership) => {
                                    const team = teamById.get(membership.team_id)
                                    const label = authorityLevelLabels[membership.authority_level || 'execution']
                                    return (
                                      <span
                                        key={membership.id}
                                        className="inline-flex h-4 items-center gap-1 rounded-md bg-[var(--aurora-neutral)] px-1.5 text-[10px] font-normal text-[var(--aurora-ink)]"
                                      >
                                        <Users className="size-2.5 text-[var(--aurora-muted)]" />
                                        {team?.name || `Equipe #${membership.team_id}`} · {label}
                                      </span>
                                    )
                                  })}
                                </div>
                              </div>
                            </div>

                            <div className={cn('flex max-w-xs shrink-0 flex-wrap items-center gap-1.5', mobile.memberRowResps)}>
                              {memberResps.slice(0, 2).map((assignment) => {
                                const responsibility = responsibilityById.get(assignment.responsibility_id)
                                return (
                                  <span
                                    key={assignment.id}
                                    title={responsibility?.name}
                                    className="max-w-[130px] truncate rounded-md bg-[var(--aurora-neutral)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--aurora-ink)]"
                                  >
                                    {responsibility?.name || `Resp #${assignment.responsibility_id}`}
                                  </span>
                                )
                              })}
                              {memberResps.length > 2 && (
                                <span className="inline-flex h-4 items-center rounded-md bg-[var(--aurora-neutral)] px-1.5 font-mono text-[10px] tabular-nums text-[var(--aurora-muted)]">
                                  +{memberResps.length - 2}
                                </span>
                              )}
                              {memberResps.length === 0 && (
                                <span className="text-[11px] text-[var(--aurora-soft)]">Sem responsabilidades</span>
                              )}
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant={selected ? 'default' : 'outline'}
                              className={cn(
                                `h-8 shrink-0 gap-1.5 text-xs font-medium ${tactilePressClass}`,
                                selected
                                  ? 'bg-[var(--aurora-purple)] text-white hover:bg-[var(--aurora-deep)] dark:text-[#221b35]'
                                  : auroraOutlineButtonClass,
                              )}
                              onClick={() => setSelectedMemberId(member.id)}
                            >
                              <UserPlus className="size-3.5" /> {selected ? 'Configurando' : 'Configurar'}
                            </Button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] shadow-xs motion-safe:animate-slide-up [animation-delay:80ms]">
                <CardHeader className="pb-3">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base text-[var(--aurora-ink)]">
                        <SlidersHorizontal className="size-4 text-[var(--aurora-purple)]" /> Matriz operacional sugerida
                      </CardTitle>
                      <CardDescription className="mt-1 text-[var(--aurora-muted)]">
                        Confere os nomes retornados pelo sistema e aplica equipes, autoridade e responsabilidades em lote. A ação é aditiva e auditada: nada existente será removido.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className={cn('shrink-0 text-xs', auroraPrimaryButtonClass, mobile.actionButton)}
                      onClick={handleApplyPeopleMatrix}
                      disabled={!matrixReady || matrixApplyPending}
                    >
                      {matrixApplyPending ? <Spinner size="sm" variant="current" /> : matrixReady ? <CheckCircle2 className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
                      {matrixApplyPending ? 'Aplicando...' : 'Aplicar matriz'}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {missingStandardTeams.length > 0 && (
                    <div className="mb-3 flex flex-col justify-between gap-3 rounded-lg border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-tint)] p-3 sm:flex-row sm:items-center motion-safe:animate-enter-smooth">
                      <div>
                        <p className="text-xs font-semibold text-[var(--aurora-ink)]">Equipes padrão ainda não cadastradas</p>
                        <p className="mt-1 text-[11px] text-[var(--aurora-muted)]">
                          A matriz precisa destas equipes para associar cada pessoa ao contexto correto: {missingStandardTeams.map((team) => team.name).join(' · ')}.
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className={cn('shrink-0 text-xs', auroraOutlineButtonClass, mobile.actionButton)}
                        onClick={handleCreateStandardTeams}
                        disabled={createTeam.isPending}
                      >
                        {createTeam.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="size-3.5" />}
                        {createTeam.isPending ? 'Criando equipes...' : 'Criar equipes padrão'}
                      </Button>
                    </div>
                  )}
                  {personMatrixRows.map((row) => {
                    const member = row.memberMatches.length === 1 ? row.memberMatches[0] : undefined
                    const rowReady = Boolean(member) && row.teamMatches.every((team) => team.candidates.length === 1) && row.responsibilityMatches.every((responsibility) => Boolean(responsibility.responsibility))
                    const teamSummary = row.teamMatches.length
                      ? row.teamMatches.map((team) => team.candidates.length === 1 ? `${team.candidates[0].name} · ${authorityLevelLabels[team.recommendation.authority]}` : `Equipe ${team.teamKey} pendente`).join(' · ')
                      : 'Somente leitura / sem equipe'
                    return (
                      <div
                        key={row.recommendation.id}
                        className={cn(`flex flex-col gap-2 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-3 text-xs transition-[border-color,box-shadow,background-color] duration-200 ${PARETO_EASE_CLASS} hover:border-[color-mix(in_srgb,var(--aurora-purple)_35%,var(--aurora-line))] hover:bg-[var(--aurora-panel)] sm:flex-row sm:items-center sm:justify-between`)}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-[var(--aurora-ink)]">{row.recommendation.label}</p>
                            <Badge variant={rowReady ? 'secondary' : 'outline'} className="text-[10px]">
                              {member ? 'Pessoa encontrada' : 'Revisar correspondência'}
                            </Badge>
                          </div>
                          <p className={cn('mt-1 truncate text-[11px] text-[var(--aurora-muted)]', mobile.allowWrap)}>
                            {member ? `${member.full_name || member.email} · ` : ''}{teamSummary}
                          </p>
                          <p className="mt-1 text-[11px] text-[var(--aurora-muted)]">{row.recommendation.note}</p>
                        </div>
                        <div className="shrink-0 text-left text-[11px] text-[var(--aurora-muted)] sm:text-right">
                          <p className="font-mono tabular-nums">{row.responsibilityMatches.length} responsabilidade(s)</p>
                          <p className={cn('mt-1 font-medium', rowReady ? 'text-[var(--aurora-green)]' : 'text-amber-600 dark:text-amber-400')}>
                            {rowReady ? 'Pronto para aplicar' : 'Pendente'}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                  {!matrixReady && matrixMissingItems.length > 0 && (
                    <p className="pt-1 text-[11px] text-amber-600 dark:text-amber-400">
                      Para liberar a aplicação, resolva: {matrixMissingItems.slice(0, 4).join(' · ')}{matrixMissingItems.length > 4 ? ` · +${matrixMissingItems.length - 4}` : ''}
                    </p>
                  )}
                  <p className="pt-1 text-[11px] text-[var(--aurora-muted)]">
                    Bruno, Diretoria e os dois Rodrigos não aparecem como atribuições: continuam sem acesso operacional e não serão alterados por este botão.
                  </p>
                </CardContent>
              </Card>

              {selectedMember && (
                <Card id="member-access-map" className={cn('scroll-mt-6 overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs motion-safe:animate-slide-up', mobile.scrollAnchor)}>
                  <CardHeader className="border-b border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
                    <div className="flex min-w-0 items-start justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <PersonAvatar
                          name={selectedMember.full_name}
                          email={selectedMember.email}
                          avatarUrl={selectedMember.avatar_base64}
                          online={isUserOnline(selectedMember.id)}
                          size="md"
                        />
                        <div className="min-w-0">
                          <CardTitle className="break-words text-base text-[var(--aurora-ink)]">
                            Mapa de {selectedMember.full_name || selectedMember.email}
                          </CardTitle>
                          <CardDescription className="mt-0.5 text-[var(--aurora-muted)]">
                            Atribuições novas têm origem, período e auditoria próprios.
                          </CardDescription>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={cn('size-8 text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)]', mobile.iconButton)}
                        onClick={() => setSelectedMemberId(undefined)}
                        aria-label="Fechar mapa"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5 p-4 sm:p-6">
                    <form
                      onSubmit={handleAssignUserTeam}
                      className="space-y-3 rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Users className="size-4 text-[var(--aurora-purple)]" />
                        <p className="text-sm font-semibold text-[var(--aurora-ink)]">Equipes da pessoa</p>
                        <span className="text-[11px] text-[var(--aurora-muted)]">(contexto de visibilidade)</span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,160px)_minmax(0,1fr)_auto] sm:items-end">
                        <div className="space-y-2">
                          <Label htmlFor="assignment-team">Equipe</Label>
                          <Select
                            value={teamAssignmentDraft.team_id || '__none__'}
                            onValueChange={(value) => setTeamAssignmentDraft((draft) => ({ ...draft, team_id: value === '__none__' ? '' : value }))}
                          >
                            <SelectTrigger id="assignment-team" className="h-8 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                              <SelectValue placeholder="Selecione uma equipe" />
                            </SelectTrigger>
                            <SelectContent className={mobile.selectContent}>
                              <SelectItem value="__none__" className="text-xs">Selecione uma equipe</SelectItem>
                              {teams.map((team) => (
                                <SelectItem key={team.id} value={String(team.id)} className="text-xs">
                                  {team.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="assignment-team-authority">Função no time</Label>
                          <Select
                            value={teamAssignmentDraft.authority_level}
                            onValueChange={(value) => setTeamAssignmentDraft((draft) => ({ ...draft, authority_level: value as AuthorityLevel }))}
                          >
                            <SelectTrigger id="assignment-team-authority" className="h-8 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className={mobile.selectContent}>
                              {Object.entries(authorityLevelLabels).map(([value, label]) => (
                                <SelectItem key={value} value={value} className="text-xs">
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="assignment-team-reason">Observação (opcional)</Label>
                          <Input
                            id="assignment-team-reason"
                            value={teamAssignmentDraft.reason}
                            onChange={(event) => setTeamAssignmentDraft((draft) => ({ ...draft, reason: event.target.value }))}
                            placeholder="Ex.: cobertura de férias"
                            className="h-8 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs"
                          />
                        </div>
                        <Button
                          type="submit"
                          size="sm"
                          className={cn('text-xs', auroraPrimaryButtonClass, mobile.actionButton, mobile.fullWidth)}
                          disabled={assignUserTeam.isPending || !teamAssignmentDraft.team_id}
                        >
                          {assignUserTeam.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="size-3.5" />} Vincular
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedMemberTeamsQuery.data?.map((membership) => (
                          <Badge key={membership.id} variant="secondary" className="gap-1.5">
                            {teamById.get(membership.team_id)?.name || `Equipe #${membership.team_id}`} · {membership.authority_level ? authorityLevelLabels[membership.authority_level] : 'Execução'}
                            <BareButton
                              type="button"
                              className={cn(`rounded-full text-[var(--aurora-muted)] transition-[color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.9] hover:text-rose-600 dark:hover:text-rose-400`)}
                              onClick={() => handleRemoveUserTeam(membership.team_id)}
                              disabled={removeUserTeam.isPending}
                              aria-label="Remover vínculo de equipe"
                            >
                              <Trash2 className="size-3" />
                            </BareButton>
                          </Badge>
                        ))}
                        {!selectedMemberTeamsQuery.data?.length && (
                          <span className="text-[11px] text-[var(--aurora-muted)]">Nenhuma equipe vinculada pelo módulo novo.</span>
                        )}
                      </div>
                    </form>

                    <form
                      onSubmit={handleAssignUserFunction}
                      className="space-y-3 rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <BriefcaseBusiness className="size-4 text-[var(--aurora-purple)]" />
                        <p className="text-sm font-semibold text-[var(--aurora-ink)]">Funções profissionais da pessoa</p>
                        <span className="text-[11px] text-[var(--aurora-muted)]">(descritivas)</span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-end">
                        <div className="space-y-2">
                          <Label htmlFor="assignment-function">Função</Label>
                          <Select
                            value={functionAssignmentDraft.function_id || '__none__'}
                            onValueChange={(value) => setFunctionAssignmentDraft((draft) => ({ ...draft, function_id: value === '__none__' ? '' : value }))}
                          >
                            <SelectTrigger id="assignment-function" className="h-8 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                              <SelectValue placeholder="Selecione uma função" />
                            </SelectTrigger>
                            <SelectContent className={mobile.selectContent}>
                              <SelectItem value="__none__" className="text-xs">Selecione uma função</SelectItem>
                              {functions.filter((item) => item.is_active).map((item) => (
                                <SelectItem key={item.id} value={String(item.id)} className="text-xs">
                                  {item.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <label className={cn('flex h-8 items-center gap-2 text-xs text-[var(--aurora-ink)]', mobile.checkLabel)}>
                          <Checkbox
                            checked={functionAssignmentDraft.is_primary}
                            onCheckedChange={(value) => setFunctionAssignmentDraft((draft) => ({ ...draft, is_primary: value === true }))}
                          /> Principal
                        </label>
                        <div className="space-y-2">
                          <Label htmlFor="assignment-function-reason">Observação (opcional)</Label>
                          <Input
                            id="assignment-function-reason"
                            value={functionAssignmentDraft.reason}
                            onChange={(event) => setFunctionAssignmentDraft((draft) => ({ ...draft, reason: event.target.value }))}
                            placeholder="Ex.: atua também em operação"
                            className="h-8 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs"
                          />
                        </div>
                        <Button
                          type="submit"
                          size="sm"
                          className={cn('text-xs', auroraPrimaryButtonClass, mobile.actionButton, mobile.fullWidth)}
                          disabled={assignUserFunction.isPending || !functionAssignmentDraft.function_id}
                        >
                          {assignUserFunction.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="size-3.5" />} Vincular
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedMemberFunctionsQuery.data?.map((assignment) => (
                          <Badge key={assignment.id} variant={assignment.is_primary ? 'secondary' : 'outline'}>
                            {functionNameById.get(assignment.function_id) || `Função #${assignment.function_id}`}
                            {assignment.is_primary ? ' · principal' : ''}
                          </Badge>
                        ))}
                        {!selectedMemberFunctionsQuery.data?.length && (
                          <span className="text-[11px] text-[var(--aurora-muted)]">Nenhuma função profissional vinculada.</span>
                        )}
                      </div>
                    </form>

                    <form
                      onSubmit={handleAssignResponsibility}
                      className="space-y-3 rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-4"
                    >
                      <div className="flex items-center gap-2">
                        <GitBranch className="size-4 text-[var(--aurora-purple)]" />
                        <p className="text-sm font-semibold text-[var(--aurora-ink)]">Atribuir responsabilidade</p>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="assignment-responsibility">Responsabilidade</Label>
                        <Select
                          value={responsibilityAssignmentDraft.responsibility_id || '__none__'}
                          onValueChange={(value) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, responsibility_id: value === '__none__' ? '' : value }))}
                        >
                          <SelectTrigger id="assignment-responsibility" className="h-8 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                            <SelectValue placeholder="Selecione uma responsabilidade" />
                          </SelectTrigger>
                          <SelectContent className={mobile.selectContent}>
                            <SelectItem value="__none__" className="text-xs">Selecione uma responsabilidade</SelectItem>
                            {responsibilities.filter((item) => item.is_active).map((item) => (
                              <SelectItem key={item.id} value={String(item.id)} className="text-xs">
                                {item.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="assignment-kind">Tipo</Label>
                          <Select
                            value={responsibilityAssignmentDraft.assignment_kind}
                            onValueChange={(value) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, assignment_kind: value as 'permanent' | 'temporary' }))}
                          >
                            <SelectTrigger id="assignment-kind" className="h-8 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className={mobile.selectContent}>
                              <SelectItem value="permanent" className="text-xs">Permanente</SelectItem>
                              <SelectItem value="temporary" className="text-xs">Temporária</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="assignment-responsibility-end">Fim (opcional)</Label>
                          <Input
                            id="assignment-responsibility-end"
                            type="datetime-local"
                            value={responsibilityAssignmentDraft.ends_at}
                            onChange={(event) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, ends_at: event.target.value }))}
                            className="h-8 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="assignment-responsibility-start">Início (opcional)</Label>
                        <Input
                          id="assignment-responsibility-start"
                          type="datetime-local"
                          value={responsibilityAssignmentDraft.starts_at}
                          onChange={(event) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, starts_at: event.target.value }))}
                          className="border-[var(--aurora-line)] bg-[var(--aurora-canvas)]"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="assignment-responsibility-reason">Motivo (opcional)</Label>
                        <Input
                          id="assignment-responsibility-reason"
                          value={responsibilityAssignmentDraft.reason}
                          onChange={(event) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, reason: event.target.value }))}
                          placeholder="Ex.: responsabilidade principal"
                          className="border-[var(--aurora-line)] bg-[var(--aurora-canvas)]"
                        />
                      </div>
                      <Button
                        type="submit"
                        size="sm"
                        className={cn('w-full text-xs', auroraPrimaryButtonClass, mobile.actionButton)}
                        disabled={assignResponsibility.isPending || !responsibilityAssignmentDraft.responsibility_id}
                      >
                        {assignResponsibility.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="size-3.5" />} Atribuir responsabilidade
                      </Button>
                    </form>

                    <div className="rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-4">
                      <div className={cn('mb-3 flex items-center justify-between gap-3', mobile.effectiveHead)}>
                        <div>
                          <p className="text-sm font-semibold text-[var(--aurora-ink)]">Acesso efetivo agora</p>
                          <p className="text-[11px] text-[var(--aurora-muted)]">Calculado pelo backend a partir dos vínculos ativos.</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn('gap-1.5 text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)]', mobile.touchButton)}
                          onClick={() => selectedMemberAccessQuery.refetch()}
                          disabled={selectedMemberAccessQuery.isFetching}
                        >
                          {selectedMemberAccessQuery.isFetching ? <Spinner size="sm" variant="current" /> : <RefreshCcw className="size-3.5" />} Atualizar
                        </Button>
                      </div>
                      {selectedMemberAccessQuery.isLoading ? (
                        <div className="flex items-center gap-2 text-xs text-[var(--aurora-muted)]">
                          <Spinner size="sm" variant="muted" /> Calculando...
                        </div>
                      ) : selectedMemberAccessQuery.isError ? (
                        <p className="text-xs text-amber-600 dark:text-amber-400">Não foi possível calcular o acesso desta pessoa.</p>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-1.5">
                            {activeMemberCapabilities.map((capability) => (
                              <Badge key={capability} variant="secondary" className="text-[10px]">
                                {capabilityDisplayName(capability)}
                              </Badge>
                            ))}
                            {!activeMemberCapabilities.length && (
                              <span className="text-xs text-[var(--aurora-muted)]">Nenhuma capacidade nova atribuída.</span>
                            )}
                          </div>
                          {!!selectedMemberAccessQuery.data?.grants.length && (
                            <div className="mt-4 grid gap-2 sm:grid-cols-2">
                              {selectedMemberAccessQuery.data.grants.map((grant, index) => (
                                <div
                                  key={`${grant.capability}-${grant.source_type}-${grant.source_id || index}`}
                                  className="flex items-start gap-2 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-2.5 text-[11px] motion-safe:animate-enter-smooth transition-colors duration-200 hover:bg-[var(--aurora-panel)]"
                                >
                                  <Eye className="mt-0.5 size-3.5 shrink-0 text-[var(--aurora-muted)]" />
                                  <span>
                                    <span className="block font-semibold text-[var(--aurora-ink)]">{capabilityDisplayName(grant.capability)}</span>
                                    <span className="text-[var(--aurora-muted)]">{grantSourceLabel(grant.source_type, grant.source_name)}</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>
        {/* ── Aba Equipes ── */}
        <TabsContent value="teams" id="organization-tab-teams" className="space-y-5 motion-safe:animate-enter-smooth">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
            <section className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold tracking-[-0.03em] text-[var(--aurora-ink)]">Equipes</h2>
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-[var(--aurora-neutral)] px-1.5 font-mono text-[11px] font-medium tabular-nums text-[var(--aurora-muted)]">
                  {teams.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNewTeamName('')
                    setNewTeamDesc('')
                    setNewTeamOpen(true)
                  }}
                  className={cn(`ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[var(--aurora-deep)] transition-[background-color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97] hover:bg-[var(--aurora-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`, mobile.actionButton)}
                >
                  <Plus className="size-3.5" /> Nova equipe
                </button>
              </div>

              <div className="mt-2 space-y-1">
                {teamOptions.filter((option) => option.kind === 'team').map((option) => {
                  const selected = selectedTeam?.key === option.key
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedTeamKey(option.key)}
                      className={cn(
                        `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-[13.5px] transition-[background-color,color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`,
                        selected
                          ? 'bg-[var(--aurora-tint)] text-[var(--aurora-deep)]'
                          : 'text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)]',
                        mobile.listButton,
                      )}
                    >
                      <Users className="size-4 shrink-0" />
                      <b className="min-w-0 flex-1 truncate font-medium text-[var(--aurora-ink)]">{option.name}</b>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <StackedAvatars people={option.members} limit={3} size="xs" />
                        <small className="min-w-3.5 font-mono text-[11px] tabular-nums">{option.members.length}</small>
                      </span>
                    </button>
                  )
                })}
              </div>

              {teamOptions.some((option) => option.kind === 'channel') && (
                <>
                  <p className="mb-1.5 mt-4 text-xs font-medium text-[var(--aurora-muted)]">Canais e áreas da empresa</p>
                  <div className="space-y-1">
                    {teamOptions.filter((option) => option.kind === 'channel').map((option) => {
                      const selected = selectedTeam?.key === option.key
                      return (
                        <button
                          key={option.key}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedTeamKey(option.key)}
                          className={cn(
                            `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-[13.5px] transition-[background-color,color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`,
                            selected
                              ? 'bg-[var(--aurora-tint)] text-[var(--aurora-deep)]'
                              : 'text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)]',
                          )}
                        >
                          <Hash className="size-4 shrink-0" />
                          <b className="min-w-0 flex-1 truncate font-medium text-[var(--aurora-ink)]">{option.name}</b>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <StackedAvatars people={option.members} limit={3} size="xs" />
                            <small className="min-w-3.5 font-mono text-[11px] tabular-nums">{option.members.length}</small>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              {teamOptions.length === 0 && (
                <p className="mt-3 rounded-xl border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-4 text-xs text-[var(--aurora-muted)]">
                  Nenhuma equipe criada ainda. Comece por &quot;Nova equipe&quot; para montar seu primeiro grupo.
                </p>
              )}
            </section>

            <section className="min-w-0 lg:border-l lg:border-[var(--aurora-line)] lg:pl-6">
              {selectedTeam ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex min-w-0 items-center gap-1.5 text-lg font-semibold tracking-[-0.03em] text-[var(--aurora-ink)]">
                      {selectedTeam.kind === 'channel' && <Hash className="size-5 shrink-0 text-[var(--aurora-deep)]" />}
                      <span className="truncate">{selectedTeam.name}</span>
                    </h2>
                    <Link
                      href="/tarefas?tab=colaboracao"
                      className={cn(`inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-xs font-medium text-[var(--aurora-ink)] transition-[background-color,color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97] hover:bg-[var(--aurora-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`, mobile.actionButton)}
                    >
                      <Hash className="size-3.5" /> Abrir canal
                    </Link>
                  </div>

                  <div
                    className={cn('relative mx-auto my-4 h-[clamp(298px,28vw,396px)] max-w-[640px] overflow-hidden rounded-2xl px-2', mobile.constellation)}
                    style={{
                      color: 'var(--aurora-purple)',
                      background: 'radial-gradient(ellipse at center, var(--aurora-tint), transparent 74%)',
                    }}
                  >
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                      <ellipse cx="50" cy="50" rx="36" ry="37" fill="none" stroke="currentColor" opacity="0.4" strokeWidth="0.28" strokeDasharray="1.2 1.25" />
                      {orbitPositions.map(({ member, x, y }, index) => (
                        <line key={member.id} x1="50" y1="50" x2={x} y2={y} stroke="currentColor" opacity="0.35" strokeWidth="0.35" />
                      ))}
                    </svg>
                    <span key={selectedTeam.key} className="absolute left-1/2 top-1/2 grid max-w-[43%] -translate-x-1/2 -translate-y-1/2 place-items-center gap-1 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-4 py-3 text-center text-sm font-semibold text-[var(--aurora-deep)] shadow-[0_4px_16px_#623a9614] motion-safe:animate-pop-in">
                      {selectedTeam.kind === 'channel'
                        ? <Hash className="size-5" aria-hidden="true" />
                        : <Users className="size-5" aria-hidden="true" />}
                      <strong className="break-words font-semibold">{selectedTeam.name}</strong>
                    </span>
                    {orbitPositions.map(({ member, x, y }, index) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => jumpToPerson(member.id)}
                        title={member.full_name || member.email}
                        className={cn(`absolute grid -translate-x-1/2 -translate-y-[46%] place-items-center gap-1 rounded-lg text-xs text-[var(--aurora-ink)] transition-transform duration-300 ${PARETO_EASE_CLASS} hover:scale-[1.08] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`)}
                        style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${index * 55}ms` }}
                      >
                        <span className={cn(`rounded-full shadow-[0_0_0_3px_var(--aurora-canvas),0_3px_9px_#51395a35] transition-shadow duration-300 ${PARETO_EASE_CLASS} hover:shadow-[0_0_0_3px_var(--aurora-purple)] motion-safe:animate-pop-in`)}>
                          <PersonAvatar
                            name={member.full_name}
                            email={member.email}
                            avatarUrl={member.avatar_base64}
                            online={isUserOnline(member.id)}
                            size="md"
                          />
                        </span>
                        <b className="rounded-md bg-[var(--aurora-canvas)] px-1.5 py-0.5 text-[11px] font-medium">
                          {firstNameOf(member.full_name || member.email)}
                        </b>
                      </button>
                    ))}
                    {!orbitPositions.length && (
                      <p className="absolute inset-x-0 bottom-3 text-center text-[11px] text-[var(--aurora-muted)]">
                        Nenhuma pessoa vinculada a este grupo ainda.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--aurora-muted)]">
                    <span className="font-mono tabular-nums">
                      {selectedTeam.members.length} {selectedTeam.members.length === 1 ? 'pessoa' : 'pessoas'}
                    </span>
                    <span className="flex-1" />
                    {selectedTeam.kind === 'channel' ? (
                      <Button
                        type="button"
                        size="sm"
                        className={cn('text-xs', auroraPrimaryButtonClass, mobile.actionButton)}
                        onClick={() => {
                          setNewTeamName(selectedTeam.name)
                          setNewTeamDesc(selectedTeam.description || '')
                          setNewTeamOpen(true)
                        }}
                      >
                        <Users className="size-3.5" /> Criar equipe com este grupo
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className={cn('text-xs', auroraPrimaryButtonClass, mobile.actionButton)}
                        onClick={() => {
                          setManagedTeamKey(selectedTeam.key)
                          setTeamMemberDraft({ userId: '', authority_level: 'execution' })
                        }}
                      >
                        <Users className="size-3.5" /> Gerenciar equipe
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <div className="grid min-h-[300px] place-items-center rounded-2xl border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-6 text-center">
                  <div>
                    <p className="text-sm font-semibold text-[var(--aurora-ink)]">Monte a primeira equipe</p>
                    <p className="mt-1 max-w-sm text-xs text-[var(--aurora-muted)]">
                      Crie uma equipe ou use uma área da empresa como ponto de partida.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>
          <p className="text-[11px] text-[var(--aurora-muted)]">
            Os canais e áreas são pontos de partida para montar equipes. Só as equipes criadas aparecem como atribuições.
          </p>
        </TabsContent>

        <TabsContent value="functions" className="space-y-4 motion-safe:animate-enter-smooth">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--aurora-ink)]">Funções profissionais</h2>
              <p className="text-xs text-[var(--aurora-muted)]">Contexto organizacional; função não concede acesso sozinha.</p>
            </div>
            <Button size="sm" className={`gap-1.5 ${tactilePressClass}`} onClick={() => setFunctionFormOpen((open) => !open)}><Plus className="size-3.5" /> Nova função</Button>
          </div>

          {functionFormOpen && (
            <Card className="rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs motion-safe:animate-slide-up">
              <CardHeader><CardTitle className="text-sm">Criar função</CardTitle><CardDescription>Informe como essa atuação é conhecida na empresa. O identificador técnico é gerado automaticamente.</CardDescription></CardHeader>
              <CardContent>
                <form onSubmit={handleCreateFunction} className="space-y-4">
                  <div className="space-y-2"><Label htmlFor="function-name">Nome</Label><Input id="function-name" value={functionDraft.name} onChange={(event) => setFunctionDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="Ex.: Supervisor Financeiro" /></div>
                  <FormActions onCancel={() => setFunctionFormOpen(false)} pending={createFunction.isPending} />
                </form>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {functions.map((item, index) => {
              const assignedUserIds = overviewIndex.activeFunctionUserIdsByFunctionId.get(item.id) ?? new Set<string>()
              const assignedMembers = Array.from(assignedUserIds)
                .map((id) => memberById.get(id))
                .filter((member): member is Member => Boolean(member))

              return (
                <Card
                  key={item.id}
                  style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                  className={cn(`rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs motion-safe:animate-slide-up transition-shadow duration-300 ${PARETO_EASE_CLASS} hover:shadow-sm`, !item.is_active && 'opacity-60')}
                >
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-[var(--aurora-ink)]">{item.name}</p>
                      <Badge variant={item.is_active ? 'secondary' : 'outline'}>{item.is_active ? 'Ativa' : 'Inativa'}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--aurora-line)] text-[11px]">
                      <span className="text-[var(--aurora-muted)] mr-1 font-mono tabular-nums">Colaboradores ({assignedMembers.length}):</span>
                      {assignedMembers.map((m) => (
                        <Badge key={m.id} variant="secondary" className="text-[10px] font-normal py-0 px-1.5 h-5">
                          {m.full_name || m.email}
                        </Badge>
                      ))}
                      {assignedMembers.length === 0 && (
                        <span className="italic text-[var(--aurora-muted)]">Ninguém vinculado</span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
            {functions.length === 0 && (
              <Card className="md:col-span-2 rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs">
                <CardContent className="p-8 text-center text-xs text-[var(--aurora-muted)]">Nenhuma função criada ainda.</CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="responsibilities" id="organization-tab-responsibilities" className="space-y-5 motion-safe:animate-enter-smooth">
          <div className={cn('grid grid-cols-2 gap-y-5 border-b border-[var(--aurora-line)] pb-5 sm:grid-cols-4', mobile.kpiGrid)}>
            {[
              { label: 'Pessoas', value: members.length },
              { label: 'Equipes', value: teams.length },
              { label: 'Responsabilidades', value: responsibilities.length },
              { label: 'Pessoas com atribuições', value: peopleWithAssignmentsCount },
            ].map((metric, index) => (
              <div
                key={metric.label}
                style={{ animationDelay: `${index * 55}ms` }}
                className={cn(
                  `min-w-0 px-4 motion-safe:animate-enter-smooth`,
                  index === 0 && 'pl-0',
                  index > 0 && 'border-l border-[var(--aurora-line)]',
                  mobile.kpiCard,
                )}
              >
                <p className="text-[12.5px] font-medium text-[var(--aurora-muted)]">{metric.label}</p>
                <p className="mt-1 font-sans text-[clamp(22px,3vw,30px)] font-semibold leading-tight tracking-[-0.04em] tabular-nums text-[var(--aurora-ink)]">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.03em] text-[var(--aurora-ink)]">Catálogo de responsabilidades</h2>
              <p className="mt-0.5 text-xs text-[var(--aurora-muted)]">Atividades redistribuíveis, ações vinculadas e pessoas atribuídas.</p>
            </div>
            <div className={cn('flex flex-wrap items-center gap-2', mobile.catalogActions)}>
              <SearchInput
                value={responsibilitySearch}
                onChange={(event) => setResponsibilitySearch(event.target.value)}
                onClear={() => setResponsibilitySearch('')}
                placeholder="Buscar responsabilidade"
                aria-label="Buscar responsabilidade"
                size="sm"
                wrapperClassName="w-full sm:w-56"
              />
              {missingResponsibilityPresets.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className={cn('text-xs', auroraOutlineButtonClass)}
                  onClick={handleCreateRecommendedCatalog}
                  disabled={recommendedCatalogPending || createResponsibility.isPending}
                  title={`${missingResponsibilityPresets.length} modelos recomendados ainda não criados`}
                >
                  {recommendedCatalogPending ? <Spinner size="sm" variant="current" /> : <SlidersHorizontal className="size-3.5" />}
                  Criar {missingResponsibilityPresets.length} recomendadas
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                className={cn('text-xs', auroraPrimaryButtonClass)}
                onClick={() => setResponsibilityFormOpen((open) => !open)}
              >
                <Plus className="size-3.5" /> Nova responsabilidade
              </Button>
            </div>
          </div>

          {responsibilityFormOpen && (
            <Card className="rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] shadow-xs motion-safe:animate-slide-up">
              <CardHeader><CardTitle className="text-sm">Criar responsabilidade</CardTitle><CardDescription>Defina a atividade e associe somente as capacidades necessárias para executá-la. O identificador técnico é gerado automaticamente.</CardDescription></CardHeader>
              <CardContent>
                <form onSubmit={handleCreateResponsibility} className="space-y-5">
                  <ResponsibilityPresetPicker
                    capabilities={capabilities}
                    selectedPresetId={selectedResponsibilityPresetId}
                    onSelect={(preset, capabilityIds) => {
                      setSelectedResponsibilityPresetId(preset.id)
                      setResponsibilityDraft((draft) => ({
                        ...draft,
                        name: preset.name,
                        capability_ids: capabilityIds,
                      }))
                    }}
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2"><Label htmlFor="responsibility-name">Nome</Label><Input id="responsibility-name" value={responsibilityDraft.name} onChange={(event) => { setSelectedResponsibilityPresetId(undefined); setResponsibilityDraft((draft) => ({ ...draft, name: event.target.value })) }} placeholder="Ex.: Gerar etiquetas" /></div>
                    <div className="space-y-2">
                      <Label htmlFor="responsibility-function">Função relacionada</Label>
                      <Select
                        value={responsibilityDraft.function_id || '__none__'}
                        onValueChange={(value) => setResponsibilityDraft((draft) => ({ ...draft, function_id: value === '__none__' ? '' : value }))}
                      >
                        <SelectTrigger id="responsibility-function" className="h-8 w-full text-xs">
                          <SelectValue placeholder="Nenhuma" />
                        </SelectTrigger>
                        <SelectContent className={mobile.selectContent}>
                          <SelectItem value="__none__">Nenhuma</SelectItem>
                          {functions.map((item) => (
                            <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <CapabilitySelector capabilities={capabilities} selected={responsibilityDraft.capability_ids} onChange={(capability_ids) => { setSelectedResponsibilityPresetId(undefined); setResponsibilityDraft((draft) => ({ ...draft, capability_ids })) }} />
                  <FormActions onCancel={() => { setResponsibilityFormOpen(false); setSelectedResponsibilityPresetId(undefined) }} pending={createResponsibility.isPending} />
                </form>
              </CardContent>
            </Card>
          )}

          <div className="overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)]">
            <div className="hidden grid-cols-[1.55fr_1.15fr_0.35fr_0.6fr_16px] items-center gap-3 border-b border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-4 py-2.5 text-[11px] font-medium text-[var(--aurora-muted)] sm:grid">
              <span>Atividade</span>
              <span>Área</span>
              <span>Ações</span>
              <span>Atribuições</span>
              <span aria-hidden="true" />
            </div>
            {responsibilities.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--aurora-muted)]">Nenhuma responsabilidade criada ainda.</div>
            ) : filteredResponsibilities.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--aurora-muted)]">Nenhuma responsabilidade encontrada para esta busca.</div>
            ) : (
              <div className="divide-y divide-[var(--aurora-line)]">
                {filteredResponsibilities.map((item, index) => {
                  const assignedUserIds = overviewIndex.activeResponsibilityUserIdsByResponsibilityId.get(item.id) ?? new Set<string>()
                  const assignedMembers = Array.from(assignedUserIds)
                    .map((id) => memberById.get(id))
                    .filter((member): member is Member => Boolean(member))
                  return (
                    <button
                      key={item.id}
                      type="button"
                      style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
                      onClick={() => {
                        setManagedResponsibilityId(item.id)
                        setResponsibilityAssignUserId('')
                        setResponsibilityAssignReason('')
                      }}
                      className={cn(
                        `group/catalog grid w-full grid-cols-1 items-center gap-2 px-4 py-3 text-left text-[13px] transition-[background-color,transform] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.995] hover:bg-[var(--aurora-hover)] focus-visible:bg-[var(--aurora-hover)] focus-visible:outline-none motion-safe:animate-enter-smooth sm:grid-cols-[1.55fr_1.15fr_0.35fr_0.6fr_16px] sm:gap-3`,
                        !item.is_active && 'opacity-60',
                        mobile.catalogRow,
                      )}
                    >
                      <span className={cn('flex min-w-0 items-center gap-2.5', mobile.catalogName)}>
                        <ResponsibilityGroupIcon group={responsibilityGroup(item)} />
                        <b className="truncate font-medium text-[var(--aurora-ink)]">{item.name}</b>
                      </span>
                      <span className={cn('truncate text-xs text-[var(--aurora-muted)]', mobile.catalogField, mobile.catalogArea)} data-label="Área">{responsibilityArea(item)}</span>
                      <span className={cn('font-mono text-xs tabular-nums text-[var(--aurora-ink)]', mobile.catalogField, mobile.catalogCount)} data-label="Ações">{item.capability_ids.length}</span>
                      <span className={cn('flex min-w-0 items-center gap-2', mobile.catalogField, mobile.catalogMembers)} data-label="Atribuições">
                        {assignedMembers.length > 0 ? (
                          <>
                            <StackedAvatars people={assignedMembers} limit={4} size="xs" />
                            <span className="font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">{assignedMembers.length}</span>
                          </>
                        ) : (
                          <span className="text-xs text-[var(--aurora-muted)]">—</span>
                        )}
                      </span>
                      <ArrowRight className={cn(`hidden size-4 text-[var(--aurora-muted)] transition-[transform,color] duration-300 ${PARETO_EASE_CLASS} group-hover/catalog:translate-x-0.5 group-hover/catalog:text-[var(--aurora-deep)] sm:block`)} aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="coverage" id="organization-tab-coverage" className="space-y-5 motion-safe:animate-enter-smooth">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.07fr)]">
            <section className="min-w-0">
              <h2 className="text-lg font-semibold tracking-[-0.03em] text-[var(--aurora-ink)]">Cobertura temporária</h2>
              <form onSubmit={handleCreateCoverage} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="coverage-absent" className="text-[12.5px] font-normal text-[var(--aurora-muted)]">Responsável</Label>
                    <Select
                      value={coverageDraft.absent_user_id || '__none__'}
                      onValueChange={(value) => setCoverageDraft((draft) => ({
                        ...draft,
                        absent_user_id: value === '__none__' ? '' : value,
                        target_user_id: draft.target_user_id === value ? '' : draft.target_user_id,
                      }))}
                    >
                      <SelectTrigger id="coverage-absent" className="h-9 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                        <SelectValue placeholder="Selecione uma pessoa" />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        <SelectItem value="__none__">Selecione uma pessoa</SelectItem>
                        {members.map((member) => (
                          <SelectItem key={member.id} value={member.id}>{member.full_name || member.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="coverage-target" className="text-[12.5px] font-normal text-[var(--aurora-muted)]">Quem cobre</Label>
                    <Select
                      value={coverageDraft.target_user_id || '__none__'}
                      onValueChange={(value) => setCoverageDraft((draft) => ({ ...draft, target_user_id: value === '__none__' ? '' : value }))}
                    >
                      <SelectTrigger id="coverage-target" className="h-9 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                        <SelectValue placeholder="Selecione uma pessoa" />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        <SelectItem value="__none__">Selecione uma pessoa</SelectItem>
                        {members.filter((member) => member.id !== coverageDraft.absent_user_id).map((member) => (
                          <SelectItem key={member.id} value={member.id}>{member.full_name || member.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="coverage-responsibility" className="text-[12.5px] font-normal text-[var(--aurora-muted)]">Responsabilidade</Label>
                  <Select
                    value={coverageDraft.responsibility_id || '__none__'}
                    onValueChange={(value) => setCoverageDraft((draft) => ({ ...draft, responsibility_id: value === '__none__' ? '' : value }))}
                  >
                    <SelectTrigger id="coverage-responsibility" className="h-9 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                      <SelectValue placeholder="Selecionar atividade" />
                    </SelectTrigger>
                    <SelectContent className={mobile.selectContent}>
                      <SelectItem value="__none__">Selecionar atividade</SelectItem>
                      {responsibilities.filter((item) => item.is_active).map((item) => (
                        <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="coverage-start" className="text-[12.5px] font-normal text-[var(--aurora-muted)]">Início</Label>
                    <Input
                      id="coverage-start"
                      type="datetime-local"
                      value={coverageDraft.starts_at}
                      onChange={(event) => setCoverageDraft((draft) => ({ ...draft, starts_at: event.target.value }))}
                      required
                      className="h-9 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="coverage-end" className="text-[12.5px] font-normal text-[var(--aurora-muted)]">Fim</Label>
                    <Input
                      id="coverage-end"
                      type="datetime-local"
                      value={coverageDraft.ends_at}
                      min={coverageDraft.starts_at || undefined}
                      onChange={(event) => setCoverageDraft((draft) => ({ ...draft, ends_at: event.target.value }))}
                      required
                      className="h-9 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="coverage-reason" className="text-[12.5px] font-normal text-[var(--aurora-muted)]">Motivo · opcional</Label>
                  <Input
                    id="coverage-reason"
                    value={coverageDraft.reason}
                    onChange={(event) => setCoverageDraft((draft) => ({ ...draft, reason: event.target.value }))}
                    placeholder="Ex. férias ou ausência"
                    className="h-9 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs"
                  />
                </div>

                <div className={cn('flex justify-end border-t border-[var(--aurora-line)] pt-4', mobile.coverageSubmit)}>
                  <Button
                    type="submit"
                    size="sm"
                    className={cn('group/btn h-9 px-3.5 text-xs', auroraPrimaryButtonClass)}
                    disabled={
                      createCoverage.isPending
                      || !coverageDraft.absent_user_id
                      || !coverageDraft.target_user_id
                      || !coverageDraft.responsibility_id
                      || !coverageDraft.starts_at
                      || !coverageDraft.ends_at
                    }
                  >
                    {createCoverage.isPending
                      ? <Spinner size="sm" variant="current" />
                      : <CalendarSync className={cn(`size-3.5 transition-transform duration-300 ${PARETO_EASE_CLASS} group-hover/btn:rotate-12`)} />}
                    Criar cobertura
                  </Button>
                </div>
              </form>
            </section>

            <section
              className={cn('grid min-h-[260px] place-items-center rounded-[18px] border border-[var(--aurora-line)] p-5', mobile.coveragePreview)}
              style={{
                backgroundImage: 'radial-gradient(circle, color-mix(in srgb, var(--aurora-purple) 22%, transparent) 1px, transparent 1px), linear-gradient(145deg, var(--aurora-tint), var(--aurora-panel))',
                backgroundSize: '14px 14px, auto',
              }}
            >
              <div className="w-[88%] max-w-md">
                <div className="flex items-center gap-4 text-[var(--aurora-deep)]">
                  <span className="grid min-w-0 flex-1 justify-items-center gap-3 text-center text-[13px] font-medium text-[var(--aurora-ink)]">
                    {coverageAbsentMember ? (
                      <>
                        <span key={`${coverageAbsentMember.id}-avatar`} className="rounded-full shadow-[0_0_0_4px_var(--aurora-canvas),0_5px_12px_#37234936] motion-safe:animate-pop-in">
                          <PersonAvatar
                            name={coverageAbsentMember.full_name}
                            email={coverageAbsentMember.email}
                            avatarUrl={coverageAbsentMember.avatar_base64}
                            online={isUserOnline(coverageAbsentMember.id)}
                            size="lg"
                          />
                        </span>
                        <span key={`${coverageAbsentMember.id}-name`} className="max-w-full truncate motion-safe:animate-enter-smooth">
                          {firstNameOf(coverageAbsentMember.full_name || coverageAbsentMember.email)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex size-[54px] items-center justify-center rounded-full border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-muted)]">
                          <UserRound className="size-5" aria-hidden="true" />
                        </span>
                        <span className="text-[var(--aurora-muted)]">Responsável</span>
                      </>
                    )}
                  </span>
                  <div className="flex flex-1 items-center gap-1.5 pb-7">
                    <i className="flex-1 border-t-2 border-dashed border-[color-mix(in_srgb,var(--aurora-purple)_45%,transparent)]" />
                    <ArrowRightLeft className="size-5 shrink-0" aria-hidden="true" />
                    <i className="flex-1 border-t-2 border-dashed border-[color-mix(in_srgb,var(--aurora-purple)_45%,transparent)]" />
                  </div>
                  <span className="grid min-w-0 flex-1 justify-items-center gap-3 text-center text-[13px] font-medium text-[var(--aurora-ink)]">
                    {coverageTargetMember ? (
                      <>
                        <span key={`${coverageTargetMember.id}-avatar`} className="rounded-full shadow-[0_0_0_4px_var(--aurora-canvas),0_5px_12px_#37234936] motion-safe:animate-pop-in">
                          <PersonAvatar
                            name={coverageTargetMember.full_name}
                            email={coverageTargetMember.email}
                            avatarUrl={coverageTargetMember.avatar_base64}
                            online={isUserOnline(coverageTargetMember.id)}
                            size="lg"
                          />
                        </span>
                        <span key={`${coverageTargetMember.id}-name`} className="max-w-full truncate motion-safe:animate-enter-smooth">
                          {firstNameOf(coverageTargetMember.full_name || coverageTargetMember.email)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex size-[54px] items-center justify-center rounded-full border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-muted)]">
                          <UserRound className="size-5" aria-hidden="true" />
                        </span>
                        <span className="text-[var(--aurora-muted)]">Quem cobre</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-center gap-3 text-sm font-medium text-[var(--aurora-ink)]">
                  <span className="tabular-nums">{coverageDraft.starts_at ? formatDateShort(coverageDraft.starts_at) : 'Início'}</span>
                  <ArrowRight className="size-4 text-[var(--aurora-deep)]" aria-hidden="true" />
                  <span className="tabular-nums">{coverageDraft.ends_at ? formatDateShort(coverageDraft.ends_at) : 'Fim'}</span>
                </div>
                <p className="mt-2 truncate text-center text-xs text-[var(--aurora-muted)]">
                  {coverageResponsibility ? coverageResponsibility.name : 'Selecione uma responsabilidade'}
                </p>
              </div>
            </section>
          </div>

          <section className="border-t border-[var(--aurora-line)] pt-5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-lg font-semibold tracking-[-0.03em] text-[var(--aurora-ink)]">Coberturas registradas</h2>
              <span className="font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">{coveragePlans.length}</span>
            </div>

            {coveragePlans.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-4 py-5">
                <p className="text-xs font-medium text-[var(--aurora-ink)]">Nenhuma cobertura registrada.</p>
                <p className="mt-1 text-[11px] text-[var(--aurora-muted)]">
                  Selecione duas pessoas, uma atividade e um período para registrar uma cobertura temporária.
                </p>
              </div>
            ) : (
              <div className="mt-2">
                {coveragePlans.map((plan: CoveragePlan, index) => {
                  const absent = memberById.get(plan.absent_user_id)
                  const targetIds = Array.from(new Set(plan.assignments.map((assignment) => assignment.target_user_id)))
                  const targets = targetIds
                    .map((id) => memberById.get(id))
                    .filter((member): member is Member => Boolean(member))
                  const responsibilityNames = Array.from(new Set(plan.assignments.map((assignment) => (
                    responsibilityById.get(assignment.responsibility_id)?.name
                    || `Responsabilidade #${assignment.responsibility_id}`
                  ))))
                  const canActivate = plan.status === 'draft'
                  const canCancel = plan.status === 'draft' || plan.status === 'active'
                  return (
                    <div
                      key={plan.id}
                      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                      className={cn(`grid items-center gap-3 border-b border-[var(--aurora-line)] py-3.5 text-xs transition-colors duration-200 ${PARETO_EASE_CLASS} last:border-b-0 motion-safe:animate-enter-smooth md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)_auto]`, mobile.coverageRow)}
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          {absent ? (
                            <PersonAvatar
                              name={absent.full_name}
                              email={absent.email}
                              avatarUrl={absent.avatar_base64}
                              size="sm"
                            />
                          ) : (
                            <UserRound className="size-4 text-[var(--aurora-muted)]" />
                          )}
                          <span className={cn('truncate font-medium text-[var(--aurora-ink)]', mobile.allowWrap)}>
                            {absent?.full_name || absent?.email || plan.absent_user_id}
                          </span>
                        </span>
                        <ArrowRight className="size-3.5 shrink-0 text-[var(--aurora-muted)]" aria-hidden="true" />
                        <span className="flex min-w-0 items-center gap-1.5">
                          <StackedAvatars people={targets} limit={2} size="xs" />
                          <span className={cn('truncate text-[var(--aurora-ink)]', mobile.allowWrap)}>
                            {targets.map((member) => member.full_name || member.email).join(', ') || '—'}
                          </span>
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className={cn('truncate font-medium text-[var(--aurora-ink)]', mobile.allowWrap)}>{responsibilityNames.join(' · ')}</p>
                        <p className={cn('mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]', mobile.allowWrap)}>
                          {formatDate(plan.starts_at)} → {formatDate(plan.ends_at)}
                          {plan.reason ? ` · ${plan.reason}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 md:justify-end">
                        <Badge variant={plan.status === 'active' ? 'secondary' : 'outline'}>
                          {coverageStatusLabel(plan.status)}
                        </Badge>
                        {canActivate && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className={cn('h-7 px-2 text-[11px]', auroraOutlineButtonClass, mobile.actionButton)}
                            onClick={() => handleActivateCoverage(plan.id)}
                            disabled={activateCoverage.isPending}
                          >
                            {activateCoverage.isPending
                              ? <Spinner size="sm" variant="current" />
                              : <CheckCircle2 className="size-3" />}
                            Ativar
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className={cn('size-7 text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-rose-600 dark:hover:text-rose-400', mobile.iconButton)}
                            onClick={() => handleCancelCoverage(plan.id)}
                            disabled={cancelCoverage.isPending}
                            aria-label={plan.status === 'active' ? 'Encerrar cobertura' : 'Remover cobertura'}
                            title={plan.status === 'active' ? 'Encerrar cobertura' : 'Remover rascunho'}
                          >
                            {cancelCoverage.isPending
                              ? <Spinner size="sm" variant="current" />
                              : <X className="size-3.5" />}
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(managedTeam)}
        onOpenChange={(open) => {
          if (!open) setManagedTeamKey(undefined)
        }}
      >
        <DialogContent className={cn('max-h-[85vh] overflow-y-auto rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5 sm:max-w-md', mobile.dialogContent)}>
          {managedTeam && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 pr-6 text-base font-semibold tracking-tight text-[var(--aurora-ink)]">
                  <Users className="size-4 text-[var(--aurora-purple)]" /> {managedTeam.name}
                </DialogTitle>
                <p className="text-xs text-[var(--aurora-muted)]">
                  {managedTeam.description || 'Gerencie os integrantes e a autoridade de cada pessoa nesta equipe.'}
                </p>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--aurora-ink)]">Integrantes</p>
                    <Badge variant="outline" className="font-mono text-[10px] tabular-nums">{managedTeam.members.length}</Badge>
                  </div>
                  <div className="mt-2 space-y-1">
                    {managedTeam.members.map((member) => {
                      const membership = overviewIndex.activeTeamMembershipByTeamUserKey.get(`${managedTeam.id}:${member.id}`)
                      return (
                        <div key={member.id} className={cn(`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-xs transition-colors duration-200 ${PARETO_EASE_CLASS} hover:bg-[var(--aurora-hover)] motion-safe:animate-enter-smooth`)}>
                          <PersonAvatar
                            name={member.full_name}
                            email={member.email}
                            avatarUrl={member.avatar_base64}
                            online={isUserOnline(member.id)}
                            size="sm"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-[var(--aurora-ink)]">{member.full_name || member.email}</span>
                            <span className="block truncate text-[11px] text-[var(--aurora-muted)]">
                              {authorityLevelLabels[membership?.authority_level || 'execution']}
                            </span>
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 shrink-0 text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-rose-600 dark:hover:text-rose-400"
                            onClick={() => handleRemoveManagedTeamMember(member.id, managedTeam.id)}
                            disabled={removeUserTeam.isPending}
                            aria-label={`Remover ${member.full_name || member.email} da equipe`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      )
                    })}
                    {!managedTeam.members.length && (
                      <p className="py-2 text-[11px] text-[var(--aurora-muted)]">Nenhuma pessoa vinculada a esta equipe ainda.</p>
                    )}
                  </div>
                </div>

                <form onSubmit={handleAddTeamMember} className="space-y-3 rounded-xl border border-[var(--aurora-line)] p-3.5">
                  <p className="text-xs font-semibold text-[var(--aurora-ink)]">Vincular pessoa</p>
                  <div className="space-y-1.5">
                    <Label htmlFor="manage-team-member" className="text-[12px] font-normal text-[var(--aurora-muted)]">Pessoa</Label>
                    <Select
                      value={teamMemberDraft.userId || '__none__'}
                      onValueChange={(value) => setTeamMemberDraft((draft) => ({ ...draft, userId: value === '__none__' ? '' : value }))}
                    >
                      <SelectTrigger id="manage-team-member" className="h-9 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                        <SelectValue placeholder="Selecione uma pessoa" />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        <SelectItem value="__none__">Selecione uma pessoa</SelectItem>
                        {members
                          .filter((member) => !managedTeamMemberIds.has(member.id))
                          .map((member) => (
                            <SelectItem key={member.id} value={member.id}>{member.full_name || member.email}</SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="manage-team-authority" className="text-[12px] font-normal text-[var(--aurora-muted)]">Autoridade no time</Label>
                    <Select
                      value={teamMemberDraft.authority_level}
                      onValueChange={(value) => setTeamMemberDraft((draft) => ({ ...draft, authority_level: value as AuthorityLevel }))}
                    >
                      <SelectTrigger id="manage-team-authority" className="h-9 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        {Object.entries(authorityLevelLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className={cn('w-full text-xs', auroraPrimaryButtonClass)}
                    disabled={assignUserTeam.isPending || !teamMemberDraft.userId}
                  >
                    {assignUserTeam.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="size-3.5" />}
                    Vincular à equipe
                  </Button>
                </form>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(managedResponsibility)}
        onOpenChange={(open) => {
          if (!open) setManagedResponsibilityId(undefined)
        }}
      >
        <DialogContent className={cn('max-h-[85vh] overflow-y-auto rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5 sm:max-w-lg', mobile.dialogContent)}>
          {managedResponsibility && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 pr-6 text-base font-semibold tracking-tight text-[var(--aurora-ink)]">
                  <ResponsibilityGroupIcon group={responsibilityGroup(managedResponsibility)} />
                  {managedResponsibility.name}
                </DialogTitle>
                <p className="text-xs text-[var(--aurora-muted)]">
                  {responsibilityArea(managedResponsibility)} · {managedResponsibility.description || 'Atividade do catálogo operacional.'}
                </p>
              </DialogHeader>

              <div className="mt-4 space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--aurora-ink)]">
                    Ações vinculadas <span className="font-mono tabular-nums text-[var(--aurora-muted)]">({managedResponsibility.capability_ids.length})</span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {managedResponsibility.capability_ids.map((id) => {
                      const capability = capabilityById.get(id)
                      return (
                        <Badge key={id} variant="secondary" className="text-[10px]">
                          {capability ? capabilityDisplayName(capability.key) : 'Capacidade indisponível'}
                        </Badge>
                      )
                    })}
                    {!managedResponsibility.capability_ids.length && (
                      <span className="text-[11px] text-[var(--aurora-muted)]">Nenhuma ação vinculada.</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--aurora-ink)]">Pessoas atribuídas</p>
                    <Badge variant="outline" className="font-mono text-[10px] tabular-nums">{managedResponsibilityAssignedMembers.length}</Badge>
                  </div>
                  <div className="mt-2 space-y-1">
                    {managedResponsibilityAssignedMembers.map((member) => (
                      <div key={member.id} className={cn(`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-xs transition-colors duration-200 ${PARETO_EASE_CLASS} hover:bg-[var(--aurora-hover)] motion-safe:animate-enter-smooth`)}>
                        <PersonAvatar
                          name={member.full_name}
                          email={member.email}
                          avatarUrl={member.avatar_base64}
                          online={isUserOnline(member.id)}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1 truncate font-medium text-[var(--aurora-ink)]">{member.full_name || member.email}</span>
                      </div>
                    ))}
                    {!managedResponsibilityAssignedMembers.length && (
                      <p className="py-2 text-[11px] text-[var(--aurora-muted)]">Ninguém atribuído a esta responsabilidade ainda.</p>
                    )}
                  </div>
                </div>

                <form onSubmit={handleCatalogAssignResponsibility} className="space-y-3 rounded-xl border border-[var(--aurora-line)] p-3.5">
                  <p className="text-xs font-semibold text-[var(--aurora-ink)]">Atribuir a uma pessoa</p>
                  <div className="space-y-1.5">
                    <Label htmlFor="catalog-assign-member" className="text-[12px] font-normal text-[var(--aurora-muted)]">Pessoa</Label>
                    <Select
                      value={responsibilityAssignUserId || '__none__'}
                      onValueChange={(value) => setResponsibilityAssignUserId(value === '__none__' ? '' : value)}
                    >
                      <SelectTrigger id="catalog-assign-member" className="h-9 w-full border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs">
                        <SelectValue placeholder="Selecione uma pessoa" />
                      </SelectTrigger>
                      <SelectContent className={mobile.selectContent}>
                        <SelectItem value="__none__">Selecione uma pessoa</SelectItem>
                        {members
                          .filter((member) => !managedResponsibilityAssignedSet.has(member.id))
                          .map((member) => (
                            <SelectItem key={member.id} value={member.id}>{member.full_name || member.email}</SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="catalog-assign-reason" className="text-[12px] font-normal text-[var(--aurora-muted)]">Motivo · opcional</Label>
                    <Input
                      id="catalog-assign-reason"
                      value={responsibilityAssignReason}
                      onChange={(event) => setResponsibilityAssignReason(event.target.value)}
                      placeholder="Ex.: atribuição principal"
                      className="h-9 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className={cn('w-full text-xs', auroraPrimaryButtonClass)}
                    disabled={assignResponsibility.isPending || !responsibilityAssignUserId}
                  >
                    {assignResponsibility.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="size-3.5" />}
                    Atribuir responsabilidade
                  </Button>
                </form>

                <div className="rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3.5">
                  <ResponsibilityChecklistTemplateEditor
                    responsibilityId={managedResponsibility.id}
                    responsibilityName={managedResponsibility.name}
                  />
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Dialog para Criar Nova Equipe ── */}
      <Dialog open={newTeamOpen} onOpenChange={setNewTeamOpen}>
        <DialogContent className={cn('sm:max-w-md rounded-xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5', mobile.dialogContent)}>
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold tracking-tight">Criar Nova Equipe</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTeamSubmit} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label htmlFor="team_name" className="text-xs font-medium text-[var(--aurora-ink)]">
                Nome da Equipe
              </Label>
              <Input
                id="team_name"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Ex: Comercial Sul"
                className="h-8 text-xs bg-[var(--aurora-panel)] border-[var(--aurora-line)]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="team_desc" className="text-xs font-medium text-[var(--aurora-ink)]">
                Descrição / Atribuições
              </Label>
              <Input
                id="team_desc"
                value={newTeamDesc}
                onChange={(e) => setNewTeamDesc(e.target.value)}
                placeholder="Ex: Responsável pelas operações comerciais da região sul"
                className="h-8 text-xs bg-[var(--aurora-panel)] border-[var(--aurora-line)]"
              />
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setNewTeamOpen(false)}
                className="h-8 text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={creatingTeam || !newTeamName.trim()}
                className="h-8 text-xs font-medium"
              >
                {creatingTeam ? <Spinner size="sm" variant="current" className="mr-1.5" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
                Criar Equipe
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className={cn('sm:max-w-md rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5', mobile.dialogContent)}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--aurora-ink)]">
              <Mail className="size-4 text-[var(--aurora-purple)]" /> Convidar pessoa
            </DialogTitle>
            <p className="text-xs text-[var(--aurora-muted)]">
              Cadastre uma pessoa da empresa para depois configurar equipes, funções, responsabilidades e acessos.
            </p>
          </DialogHeader>
          <form onSubmit={handleInviteSubmit} className="mt-2 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite_name" className="text-xs font-medium text-[var(--aurora-ink)]">
                Nome completo
              </Label>
              <Input
                id="invite_name"
                value={inviteName}
                onChange={(event) => setInviteName(event.target.value)}
                placeholder="Ex.: Ana Souza"
                className="h-8 border-[var(--aurora-line)] bg-[var(--aurora-panel)] text-xs"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite_email" className="text-xs font-medium text-[var(--aurora-ink)]">
                E-mail corporativo
              </Label>
              <Input
                id="invite_email"
                type="email"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="nome@animoshop.com.br"
                className="h-8 border-[var(--aurora-line)] bg-[var(--aurora-panel)] text-xs"
                required
              />
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setInviteOpen(false)}
                className={cn('text-xs', auroraOutlineButtonClass)}
                disabled={createMember.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                className={cn('text-xs font-medium', auroraPrimaryButtonClass)}
                disabled={createMember.isPending || !inviteName.trim() || !inviteEmail.trim()}
              >
                {createMember.isPending ? <Spinner size="sm" variant="current" /> : <UserPlus className="size-3.5" />}
                {createMember.isPending ? 'Convidando...' : 'Convidar pessoa'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
