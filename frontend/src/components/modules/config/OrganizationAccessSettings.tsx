'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Eye,
  GitBranch,
  KeyRound,
  LockKeyhole,
  Plus,
  RefreshCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  UserRoundCog,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

import { usePresence } from '@/context/PresenceContext'
import { useMembers } from '@/hooks/use-members'
import { useCreateTeam, useTeams } from '@/hooks/use-teams'
import {
  useActivateCoverage,
  useAssignUserFunction,
  useAssignResponsibility,
  useAssignUserTeam,
  useCoveragePlans,
  useCreateCoverage,
  useCreateOrganizationFunction,
  useCreateOperationalResponsibility,
  useOrganizationCapabilities,
  useOperationalResponsibilities,
  useOrganizationFunctions,
  useOrganizationOverview,
  useUserEffectiveAccess,
  useUserFunctionAssignments,
  useRemoveUserTeam,
  useUserTeamMemberships,
} from '@/hooks/use-organization'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { TagBadge } from '@/components/ui/tag-badge'
import { BareButton, Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { SearchInput } from '@/components/ui/search-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { StatusBadge } from '@/components/ui/status-badge'
import { KpiCard, KpiGrid } from '@/components/layout/page'
import { ResponsibilityChecklistTemplateEditor } from './ResponsibilityChecklistTemplateEditor'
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
  ai: 'IA',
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
  focus_ai_suggest: 'Executar sugestão de foco',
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
  execute_analysis: 'Executar análise',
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

function toIsoOrUndefined(value: string) {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

type CoverageDraftAssignment = {
  responsibility_id: string
  target_user_id: string
  mode: 'share' | 'replace' | 'read_only'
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
    <div className="space-y-3 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] p-4">
      <div className="flex items-start gap-2">
        <SlidersHorizontal className="mt-0.5 size-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
        <div>
          <p className="text-xs font-semibold">Começar por um modelo recomendado</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Um clique preenche o nome e todas as ações reais desta atividade. Você ainda pode ajustar antes de salvar.</p>
        </div>
      </div>
      <div className="space-y-3">
        {Object.entries(groupedPresets).map(([group, presets]) => (
          <div key={group} className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">{responsibilityPresetGroupLabels[group as ResponsibilityPreset['group']]}</p>
            <div className="flex flex-wrap gap-1.5">
              {presets?.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  size="sm"
                  variant={selectedPresetId === preset.id ? 'default' : 'outline'}
                  className="h-auto min-h-8 whitespace-normal px-2.5 py-1.5 text-left text-[11px]"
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
          <p className="mt-1 text-[11px] text-muted-foreground">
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
            <div key={group} className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
              <div className="flex items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-3 py-2.5">
                <p className="text-xs font-semibold">{capabilityResourceLabels[group] || group}</p>
                <Badge variant="outline" className="text-[10px] font-mono tabular-nums">{groupSelectedCount}/{items.length}</Badge>
              </div>
              <div className="overflow-x-auto">
                <Table className="w-full min-w-[560px] text-left text-xs">
                  <TableHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <TableRow><TableHead className="w-10 px-3 py-2" /><TableHead className="px-3 py-2 font-medium">Permissão</TableHead><TableHead className="w-44 px-3 py-2 font-medium">Ação</TableHead><TableHead className="w-24 px-3 py-2 text-right font-medium">Estado</TableHead></TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                    {items.map((row) => {
                      const checked = isRowChecked(row)
                      return (
                        <TableRow key={row.id} className={cn('transition-colors', checked && 'bg-indigo-500/[0.04]')}>
                          <TableCell className="px-3 py-3 align-top">
                            {row.fixed ? <span className="inline-flex size-5 items-center justify-center rounded-md bg-indigo-500 text-white" aria-label="Sempre ativo"><CheckCircle2 className="size-3.5" /></span> : <Checkbox id={row.id} checked={checked} onCheckedChange={(value) => {
                              const next = value === true
                                ? [...new Set([...selected, ...row.capabilityIds])]
                                : selected.filter((id) => !row.capabilityIds.includes(id))
                              onChange(next)
                            }} aria-label={`Selecionar ${row.title}`} />}
                          </TableCell>
                          <TableCell className="px-3 py-3 align-top"><label htmlFor={row.fixed ? undefined : row.id} className={cn('block', !row.fixed && 'cursor-pointer')}><span className="flex items-center gap-1.5 font-medium text-foreground">{row.title}{row.is_sensitive && <LockKeyhole className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />}</span>{row.detail && <span className={cn('mt-1 block text-[10px]', row.fixed ? 'text-muted-foreground' : 'font-mono text-muted-foreground')}>{row.detail}</span>}</label></TableCell>
                          <TableCell className="px-3 py-3 align-top"><Badge variant="outline" className="font-normal">{row.actionLabel}</Badge></TableCell>
                          <TableCell className="px-3 py-3 text-right align-top"><span className={cn('text-[11px] font-medium', checked ? 'text-indigo-600 dark:text-indigo-400' : 'text-muted-foreground')}>{row.fixed ? 'Sempre ativo' : checked ? 'Incluída' : 'Disponível'}</span></TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )
        })}
      </div> : <div className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-xs text-muted-foreground">Nenhuma permissão encontrada para esta busca.</div>) : <div className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-xs text-muted-foreground">Nenhuma capacidade está disponível para atribuição.</div>}
      {capabilities.some((capability) => !capability.implemented) && (
        <p className="text-[11px] text-muted-foreground">
          Outras ações estão em planejamento e não aparecem aqui até serem implementadas.
        </p>
      )}
    </div>
  )
}

function FormActions({ onCancel, pending }: { onCancel: () => void; pending: boolean }) {
  return (
    <div className="flex justify-end gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
      <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>Cancelar</Button>
      <Button type="submit" size="sm" disabled={pending} className="gap-1.5">
        {pending ? <Spinner size="sm" variant="current" /> : <CheckCircle2 className="size-3.5" />}
        Salvar
      </Button>
    </div>
  )
}

export function OrganizationAccessSettings() {
  const { isUserOnline } = usePresence()
  const membersQuery = useMembers()
  const teamsQuery = useTeams()
  const createTeam = useCreateTeam()
  const functionsQuery = useOrganizationFunctions()
  const capabilitiesQuery = useOrganizationCapabilities()
  const responsibilitiesQuery = useOperationalResponsibilities()
  const overviewQuery = useOrganizationOverview()
  const createFunction = useCreateOrganizationFunction()
  const createResponsibility = useCreateOperationalResponsibility()
  const assignUserFunction = useAssignUserFunction()
  const assignResponsibility = useAssignResponsibility()
  const assignUserTeam = useAssignUserTeam()
  const removeUserTeam = useRemoveUserTeam()
  const coveragePlansQuery = useCoveragePlans()
  const createCoverage = useCreateCoverage()
  const activateCoverage = useActivateCoverage()

  const [functionFormOpen, setFunctionFormOpen] = useState(false)
  const [responsibilityFormOpen, setResponsibilityFormOpen] = useState(false)
  const [newTeamOpen, setNewTeamOpen] = useState(false)
  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamDesc, setNewTeamDesc] = useState('')
  const [creatingTeam, setCreatingTeam] = useState(false)
  const [memberFilter, setMemberFilter] = useState('')
  const [teamFilter, setTeamFilter] = useState('')
  const [selectedResponsibilityPresetId, setSelectedResponsibilityPresetId] = useState<string>()
  const [recommendedCatalogPending, setRecommendedCatalogPending] = useState(false)
  const [matrixApplyPending, setMatrixApplyPending] = useState(false)
  const [selectedMemberId, setSelectedMemberId] = useState<string>()
  const [functionAssignmentDraft, setFunctionAssignmentDraft] = useState({ function_id: '', is_primary: false, reason: '' })
  const [teamAssignmentDraft, setTeamAssignmentDraft] = useState<{ team_id: string; authority_level: AuthorityLevel; reason: string }>({ team_id: '', authority_level: 'execution', reason: '' })
  const [responsibilityAssignmentDraft, setResponsibilityAssignmentDraft] = useState({ responsibility_id: '', assignment_kind: 'permanent' as 'permanent' | 'temporary', starts_at: '', ends_at: '', reason: '' })
  const [coverageDraft, setCoverageDraft] = useState({ absent_user_id: '', starts_at: '', ends_at: '', reason: '', assignments: [] as CoverageDraftAssignment[] })
  const [lastCoverage, setLastCoverage] = useState<Awaited<ReturnType<typeof createCoverage.mutateAsync>>>()
  const [guidedSetupOpen, setGuidedSetupOpen] = useState(false)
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
  const functions = functionsQuery.data || []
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
  const selectedMember = members.find((member) => member.id === selectedMemberId)
  const selectedMemberAccessQuery = useUserEffectiveAccess(selectedMemberId)
  const selectedMemberFunctionsQuery = useUserFunctionAssignments(selectedMemberId)
  const selectedMemberTeamsQuery = useUserTeamMemberships(selectedMemberId)
  const loading = membersQuery.isLoading || teamsQuery.isLoading || functionsQuery.isLoading || capabilitiesQuery.isLoading || responsibilitiesQuery.isLoading || coveragePlansQuery.isLoading
  const error = membersQuery.isError || teamsQuery.isError || functionsQuery.isError || capabilitiesQuery.isError || responsibilitiesQuery.isError || coveragePlansQuery.isError

  const capabilityById = useMemo(() => new Map(capabilities.map((capability) => [capability.id, capability])), [capabilities])
  const guidedMember = members.find((member) => member.id === guidedDraft.memberId)
  const guidedTeam = teams.find((team) => String(team.id) === guidedDraft.teamId)
  const guidedResponsibilities = responsibilities.filter((item) => guidedDraft.responsibilityIds.includes(item.id))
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
        responsibility: preset ? responsibilities.find((item) => item.slug === slugify(preset.name)) : undefined,
      }
    })
    return { recommendation, memberMatches, teamMatches, responsibilityMatches }
  }), [members, responsibilities, teams])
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

  const openGuidedSetup = () => {
    setGuidedStep(0)
    setGuidedDraft({
      memberId: selectedMemberId || '',
      teamId: '',
      teamAuthority: 'execution',
      responsibilityIds: [],
    })
    setGuidedSetupOpen(true)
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
    if (!coverageDraft.absent_user_id || !coverageDraft.starts_at || !coverageDraft.ends_at) {
      toast.error('Selecione a pessoa ausente e o período da cobertura')
      return
    }
    const startsAt = toIsoOrUndefined(coverageDraft.starts_at)
    const endsAt = toIsoOrUndefined(coverageDraft.ends_at)
    if (!startsAt || !endsAt || new Date(endsAt) <= new Date(startsAt)) {
      toast.error('O fim da cobertura deve ser posterior ao início')
      return
    }
    if (coverageDraft.assignments.some((assignment) => !assignment.responsibility_id || !assignment.target_user_id)) {
      toast.error('Complete todas as linhas de distribuição')
      return
    }
    try {
      const plan = await createCoverage.mutateAsync({
        absent_user_id: coverageDraft.absent_user_id,
        starts_at: startsAt,
        ends_at: endsAt,
        reason: coverageDraft.reason || undefined,
        assignments: coverageDraft.assignments.map((assignment) => ({
          responsibility_id: Number(assignment.responsibility_id),
          target_user_id: assignment.target_user_id,
          mode: assignment.mode,
        })),
      })
      setLastCoverage(plan)
      toast.success('Prévia de cobertura criada')
      setCoverageDraft((draft) => ({ ...draft, assignments: [] }))
    } catch {
      toast.error('Não foi possível criar a cobertura')
    }
  }

  const handleActivateCoverage = async () => {
    if (!lastCoverage) return
    try {
      const plan = await activateCoverage.mutateAsync(lastCoverage.id)
      setLastCoverage(plan)
      toast.success('Cobertura ativada')
    } catch {
      toast.error('Não foi possível ativar a cobertura')
    }
  }

  const addCoverageAssignment = () => {
    setCoverageDraft((draft) => ({
      ...draft,
      assignments: [...draft.assignments, { responsibility_id: '', target_user_id: '', mode: 'share' }],
    }))
  }

  const updateCoverageAssignment = (index: number, patch: Partial<CoverageDraftAssignment>) => {
    setCoverageDraft((draft) => ({
      ...draft,
      assignments: draft.assignments.map((assignment, assignmentIndex) => assignmentIndex === index ? { ...assignment, ...patch } : assignment),
    }))
  }

  const removeCoverageAssignment = (index: number) => {
    setCoverageDraft((draft) => ({ ...draft, assignments: draft.assignments.filter((_assignment, assignmentIndex) => assignmentIndex !== index) }))
  }

  if (loading) {
    return <div className="flex min-h-64 items-center justify-center"><Spinner size="lg" variant="muted" /></div>
  }

  if (error) {
    return (
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
        <CardContent className="flex min-h-48 flex-col items-center justify-center gap-2 text-center">
          <ShieldCheck className="size-7 text-amber-600 dark:text-amber-400" />
          <p className="font-semibold">Não foi possível carregar a organização</p>
          <p className="max-w-md text-xs text-muted-foreground">Verifique sua permissão de Configuração ou aplique a migração do módulo de organização.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
        <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl">Organização & Acessos</CardTitle>
                <StatusBadge status="active">Base ativa</StatusBadge>
              </div>
              <CardDescription className="mt-2 max-w-2xl">
                Defina responsabilidades que podem ser distribuídas entre pessoas e equipes. O backend calcula as permissões; esta tela apenas administra o mapa.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={openGuidedSetup}>
                <SlidersHorizontal className="size-3.5" /> Configuração guiada
              </Button>
              <div className="flex h-8 items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 text-xs text-muted-foreground">
                <Clock3 className="size-3.5 text-indigo-600 dark:text-indigo-400" />
                Alterações auditadas
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          <KpiGrid cols={4} className="mb-0">
            <KpiCard
              title="Pessoas"
              value={members.length}
              numericValue={members.length}
              icon={<Users className="size-4 text-indigo-600 dark:text-indigo-400" />}
              subtitle="Membros cadastrados"
            />
            <KpiCard
              title="Funções"
              value={functions.length}
              numericValue={functions.length}
              icon={<BriefcaseBusiness className="size-4 text-indigo-600 dark:text-indigo-400" />}
              subtitle="Papéis na organização"
            />
            <KpiCard
              title="Responsabilidades"
              value={responsibilities.length}
              numericValue={responsibilities.length}
              icon={<UserRoundCog className="size-4 text-indigo-600 dark:text-indigo-400" />}
              subtitle="Atividades mapeadas"
            />
            <KpiCard
              title="Capacidades ativas"
              value={implementedCapabilities.length}
              numericValue={implementedCapabilities.length}
              icon={<KeyRound className="size-4 text-indigo-600 dark:text-indigo-400" />}
              subtitle="Permissões no sistema"
            />
          </KpiGrid>
        </CardContent>
      </Card>

      {guidedSetupOpen && (
        <Card className="overflow-hidden rounded-xl border border-indigo-500/30 bg-white dark:bg-[#131316] shadow-xs">
          <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-indigo-500/[0.03]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="size-4 text-indigo-600 dark:text-indigo-400" /> Configuração guiada</CardTitle>
                <CardDescription className="mt-1">Atribua o contexto de uma pessoa em poucos passos. Todas as etapas, exceto a pessoa, são opcionais.</CardDescription>
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-8" onClick={resetGuidedSetup} aria-label="Fechar configuração guiada"><X className="size-4" /></Button>
            </div>
            <div className="grid gap-2 pt-3 sm:grid-cols-3">
              {guidedSteps.map((step, index) => {
                const Icon = step.icon
                const active = guidedStep === index
                const complete = guidedStep > index
                return (
                  <div key={step.label} className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px]', active && 'border-indigo-500/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium', complete && 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', !active && !complete && 'border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground')}>
                    {complete ? <CheckCircle2 className="size-3.5 shrink-0" /> : <Icon className="size-3.5 shrink-0" />}
                    <span className="truncate">{step.label}</span>
                  </div>
                )
              })}
            </div>
          </CardHeader>
          <CardContent className="space-y-5 p-4 sm:p-6">
            {guidedStep === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="guided-member">Pessoa</Label>
                  <Select
                    value={guidedDraft.memberId || '__none__'}
                    onValueChange={(value) => setGuidedDraft((draft) => ({ ...draft, memberId: value === '__none__' ? '' : value }))}
                  >
                    <SelectTrigger id="guided-member" className="h-8 w-full text-xs">
                      <SelectValue placeholder="Selecione uma pessoa" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__" className="text-xs">Selecione uma pessoa</SelectItem>
                      {members.filter((member) => member.is_active).map((member) => (
                        <SelectItem key={member.id} value={member.id} className="text-xs">
                          {member.full_name || member.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">A configuração será aplicada somente a esta pessoa.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="guided-team">Equipe <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px]">
                    <Select
                      value={guidedDraft.teamId || '__none__'}
                      onValueChange={(value) => setGuidedDraft((draft) => ({ ...draft, teamId: value === '__none__' ? '' : value }))}
                    >
                      <SelectTrigger id="guided-team" className="h-8 w-full text-xs">
                        <SelectValue placeholder="Sem equipe agora" />
                      </SelectTrigger>
                      <SelectContent>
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
                      <SelectContent>
                        {Object.entries(authorityLevelLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value} className="text-xs">
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-[11px] text-muted-foreground">A função no time define os poderes de fluxo. As responsabilidades definem o que pode ser executado.</p>
                </div>
              </div>
            )}

            {guidedStep === 1 && (
              <div className="space-y-4">
                <div><p className="text-sm font-semibold">Quais atividades essa pessoa executa?</p><p className="mt-1 text-xs text-muted-foreground">Selecione uma ou mais responsabilidades. Elas serão atribuídas como permanentes; coberturas temporárias continuam na aba “Coberturas”.</p></div>
                {responsibilities.length > 0 ? <div className="grid gap-2 sm:grid-cols-2">{responsibilities.filter((item) => item.is_active).map((item) => <label key={item.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3 text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181b]"><Checkbox checked={guidedDraft.responsibilityIds.includes(item.id)} onCheckedChange={(value) => setGuidedDraft((draft) => ({ ...draft, responsibilityIds: value === true ? [...new Set([...draft.responsibilityIds, item.id])] : draft.responsibilityIds.filter((id) => id !== item.id) }))} /><span><span className="block font-medium">{item.name}</span><span className="mt-1 block text-[11px] text-muted-foreground">{item.description || 'Sem descrição'}</span></span></label>)}</div> : <p className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-xs text-muted-foreground">Nenhuma responsabilidade foi criada no catálogo. Você pode pular esta etapa e criar uma na aba “Responsabilidades”.</p>}
              </div>
            )}

            {guidedStep === 2 && (
              <div className="space-y-4">
                <div><p className="text-sm font-semibold">Confira antes de aplicar</p><p className="mt-1 text-xs text-muted-foreground">Nada será alterado até você clicar em “Aplicar configuração”.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 text-xs"><p className="font-semibold">Pessoa</p><p className="mt-1 text-muted-foreground">{guidedMember?.full_name || guidedMember?.email || '—'}</p><p className="mt-2 font-semibold">Equipe</p><p className="mt-1 text-muted-foreground">{guidedTeam ? `${guidedTeam.name} · ${authorityLevelLabels[guidedDraft.teamAuthority]}` : 'Nenhuma alteração'}</p></div>
                  <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 text-xs"><p className="font-semibold">Função no time</p><p className="mt-1 text-muted-foreground">{guidedTeam ? authorityLevelLabels[guidedDraft.teamAuthority] : 'Nenhuma alteração'}</p><p className="mt-2 font-semibold">Próximo passo</p><p className="mt-1 text-muted-foreground">A pessoa executará somente as responsabilidades selecionadas.</p></div>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3 text-xs"><p className="font-semibold">Responsabilidades (<span className="font-mono tabular-nums">{guidedResponsibilities.length}</span>)</p>{guidedResponsibilities.length ? <div className="mt-2 flex flex-wrap gap-1.5">{guidedResponsibilities.map((item) => <Badge key={item.id} variant="secondary">{item.name}</Badge>)}</div> : <p className="mt-1 text-muted-foreground">Nenhuma alteração</p>}</div>
                <p className="text-[11px] text-muted-foreground">A função define o nível de autoridade dentro da equipe. As responsabilidades definem o que a pessoa pode executar.</p>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
              <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => setGuidedStep((step) => Math.max(step - 1, 0))} disabled={guidedStep === 0 || guidedPending}><ArrowLeft className="size-3.5" /> Voltar</Button>
              {guidedStep === guidedSteps.length - 1 ? <Button type="button" size="sm" className="gap-1.5" onClick={handleGuidedApply} disabled={guidedPending || !guidedDraft.memberId}>{guidedPending ? <Spinner size="sm" variant="current" /> : <CheckCircle2 className="size-3.5" />} Aplicar configuração</Button> : <Button type="button" size="sm" className="gap-1.5" onClick={handleGuidedNext} disabled={guidedPending}>{guidedStep === 0 && !guidedDraft.memberId ? 'Selecione uma pessoa' : 'Continuar'} <ArrowRight className="size-3.5" /></Button>}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="people" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="h-8 p-1 bg-zinc-100/80 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex overflow-x-auto no-scrollbar">
            <TabsTrigger value="people" className="gap-1.5 text-xs">
              <Users className="size-3.5" /> Pessoas
              <Badge variant="secondary" size="xs" className="ml-1 font-mono tabular-nums">
                {members.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="teams" className="gap-1.5 text-xs">
              <BriefcaseBusiness className="size-3.5" /> Equipes
              <Badge variant="secondary" size="xs" className="ml-1 font-mono tabular-nums">
                {teams.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="responsibilities" className="gap-1.5 text-xs">
              <UserRoundCog className="size-3.5" /> Responsabilidades
              <Badge variant="secondary" size="xs" className="ml-1 font-mono tabular-nums">
                {responsibilities.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="coverage" className="gap-1.5 text-xs">
              <Clock3 className="size-3.5" /> Coberturas
              {coveragePlans.length > 0 && (
                <Badge variant="secondary" size="xs" className="ml-1 font-mono tabular-nums">
                  {coveragePlans.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setNewTeamOpen(true)}
              className="h-8 text-xs gap-1.5"
            >
              <Plus className="size-3.5" /> Nova Equipe
            </Button>
          </div>
        </div>

        <TabsContent value="people" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Gestão de Pessoas & Acessos</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Selecione uma pessoa para inspecionar equipes, autoridade e responsabilidades operacionais.
              </p>
            </div>
            <SearchInput
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              onClear={() => setMemberFilter('')}
              placeholder="Buscar por nome, email ou cargo..."
              size="sm"
              wrapperClassName="w-full sm:w-64 shrink-0"
            />
          </div>

          <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
            <CardContent className="p-0">
              <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {members
                  .filter((m) => {
                    if (!memberFilter.trim()) return true
                    const q = memberFilter.toLowerCase().trim()
                    return (
                      (m.full_name || '').toLowerCase().includes(q) ||
                      (m.email || '').toLowerCase().includes(q) ||
                      (m.nickname || '').toLowerCase().includes(q)
                    )
                  })
                  .map((member) => {
                    const selected = selectedMemberId === member.id
                    const overview = overviewQuery.data
                    const memberTeams = overview?.team_memberships.filter((m) => m.user_id === member.id && m.is_active) || []
                    const memberFunctions = overview?.function_assignments.filter((f) => f.user_id === member.id && f.is_active) || []
                    const memberPrimaryFunction = memberFunctions.find((f) => f.is_primary) || memberFunctions[0]
                    const primaryFunctionName = memberPrimaryFunction ? functions.find((fn) => fn.id === memberPrimaryFunction.function_id)?.name : null
                    const memberResps = overview?.responsibility_assignments.filter((r) => r.user_id === member.id && r.is_active) || []

                    return (
                      <div
                        key={member.id}
                        className={cn(
                          'flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-3.5 transition-colors',
                          selected ? 'bg-indigo-500/[0.04]' : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40',
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            <div className="flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-xs font-mono font-bold text-foreground overflow-hidden">
                              {member.avatar_base64 ? (
                                <img
                                  src={member.avatar_base64}
                                  alt={member.full_name || member.email}
                                  className="size-full object-cover"
                                />
                              ) : (
                                initials(member.full_name)
                              )}
                            </div>
                            {isUserOnline(member.id) && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#131316]"
                                title="Online agora"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {member.full_name || member.email}
                              </p>
                              {primaryFunctionName && (
                                <Badge variant="outline" className="text-[10px] font-medium border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-foreground py-0 px-1.5 h-4">
                                  {primaryFunctionName}
                                </Badge>
                              )}
                              <StatusBadge size="xs" status={isUserOnline(member.id) ? "online" : "neutral"}>
                                {isUserOnline(member.id) ? "Online" : "Offline"}
                              </StatusBadge>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-[11px] text-muted-foreground mr-1">
                                @{member.nickname || member.email.split('@')[0]}
                              </span>
                              {memberTeams.map((membership) => {
                                const team = teams.find((t) => t.id === membership.team_id)
                                const label = authorityLevelLabels[membership.authority_level || 'execution']
                                return (
                                  <Badge key={membership.id} variant="secondary" className="text-[10px] font-normal py-0 px-1.5 h-4 gap-1">
                                    <Users className="size-2.5 text-muted-foreground" />
                                    {team?.name || `Equipe #${membership.team_id}`} · {label}
                                  </Badge>
                                )
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Coluna de Access Scope */}
                        <div className="flex items-center gap-1.5 flex-wrap max-w-xs shrink-0">
                          {memberResps.slice(0, 2).map((r) => {
                            const resp = responsibilities.find((item) => item.id === r.responsibility_id)
                            return (
                              <TagBadge
                                key={r.id}
                                className="max-w-[130px] truncate font-mono"
                                title={resp?.name}
                              >
                                {resp?.name || `Resp #${r.responsibility_id}`}
                              </TagBadge>
                            )
                          })}
                          {memberResps.length > 2 && (
                            <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
                              +{memberResps.length - 2}
                            </Badge>
                          )}
                          {memberResps.length === 0 && (
                            <span className="text-[11px] text-muted-foreground">Sem responsabilidades</span>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant={selected ? 'default' : 'outline'}
                          className="gap-1.5 shrink-0 h-8 text-xs font-medium"
                          onClick={() => setSelectedMemberId(member.id)}
                        >
                          <UserPlus className="size-3.5" /> {selected ? 'Configurando' : 'Configurar'}
                        </Button>
                      </div>
                    )
                  })}
                {members.length === 0 && (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    Nenhuma pessoa cadastrada.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.025] shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="size-4 text-indigo-600 dark:text-indigo-400" /> Matriz operacional sugerida</CardTitle>
                  <CardDescription className="mt-1">Confere os nomes retornados pelo sistema e aplica equipes, autoridade e responsabilidades em lote. A ação é aditiva e auditada: nada existente será removido.</CardDescription>
                </div>
                <Button type="button" size="sm" className="shrink-0 gap-1.5" onClick={handleApplyPeopleMatrix} disabled={!matrixReady || matrixApplyPending}>
                  {matrixApplyPending ? <Spinner size="sm" variant="current" /> : matrixReady ? <CheckCircle2 className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
                  {matrixApplyPending ? 'Aplicando...' : 'Aplicar matriz'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {missingStandardTeams.length > 0 && (
                <div className="mb-3 flex flex-col justify-between gap-3 rounded-lg border border-dashed border-indigo-500/35 bg-indigo-500/[0.04] p-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-semibold">Equipes padrão ainda não cadastradas</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">A matriz precisa destas equipes para associar cada pessoa ao contexto correto: {missingStandardTeams.map((team) => team.name).join(' · ')}.</p>
                  </div>
                  <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={handleCreateStandardTeams} disabled={createTeam.isPending}>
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
                  <div key={row.recommendation.id} className="flex flex-col gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{row.recommendation.label}</p><Badge variant={rowReady ? 'secondary' : 'outline'} className="text-[10px]">{member ? 'Pessoa encontrada' : 'Revisar correspondência'}</Badge></div>
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">{member ? `${member.full_name || member.email} · ` : ''}{teamSummary}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">{row.recommendation.note}</p>
                    </div>
                    <div className="shrink-0 text-left text-[11px] text-muted-foreground sm:text-right">
                      <p className="font-mono tabular-nums">{row.responsibilityMatches.length} responsabilidade(s)</p>
                      <p className={cn('mt-1 font-medium', rowReady ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400')}>{rowReady ? 'Pronto para aplicar' : 'Pendente'}</p>
                    </div>
                  </div>
                )
              })}
              {!matrixReady && matrixMissingItems.length > 0 && (
                <p className="pt-1 text-[11px] text-amber-600 dark:text-amber-400">Para liberar a aplicação, resolva: {matrixMissingItems.slice(0, 4).join(' · ')}{matrixMissingItems.length > 4 ? ` · +${matrixMissingItems.length - 4}` : ''}</p>
              )}
              <p className="pt-1 text-[11px] text-muted-foreground">Bruno, Diretoria e os dois Rodrigos não aparecem como atribuições: continuam sem acesso operacional e não serão alterados por este botão.</p>
            </CardContent>
          </Card>

          {selectedMember && (
            <Card className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
              <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="relative shrink-0">
                      <div className="flex size-10 items-center justify-center rounded-full bg-zinc-100 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-xs font-mono font-bold text-foreground overflow-hidden">
                        {selectedMember.avatar_base64 ? (
                          <img
                            src={selectedMember.avatar_base64}
                            alt={selectedMember.full_name || selectedMember.email}
                            className="size-full object-cover"
                          />
                        ) : (
                          initials(selectedMember.full_name)
                        )}
                      </div>
                      {isUserOnline(selectedMember.id) && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#131316]"
                          title="Online agora"
                        />
                      )}
                    </div>
                    <div>
                      <CardTitle className="text-base">Mapa de {selectedMember.full_name || selectedMember.email}</CardTitle>
                      <CardDescription className="mt-0.5">Atribuições novas têm origem, período e auditoria próprios.</CardDescription>
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setSelectedMemberId(undefined)} aria-label="Fechar mapa"><X className="size-4" /></Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 p-4 sm:p-6">
                <form onSubmit={handleAssignUserTeam} className="space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-4">
                  <div className="flex items-center gap-2"><Users className="size-4 text-indigo-600 dark:text-indigo-400" /><p className="text-sm font-semibold">Equipes da pessoa</p><span className="text-[11px] text-muted-foreground">(contexto de visibilidade)</span></div>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,160px)_minmax(0,1fr)_auto] sm:items-end">
                    <div className="space-y-2">
                      <Label htmlFor="assignment-team">Equipe</Label>
                      <Select
                        value={teamAssignmentDraft.team_id || '__none__'}
                        onValueChange={(value) => setTeamAssignmentDraft((draft) => ({ ...draft, team_id: value === '__none__' ? '' : value }))}
                      >
                        <SelectTrigger id="assignment-team" className="h-8 w-full text-xs">
                          <SelectValue placeholder="Selecione uma equipe" />
                        </SelectTrigger>
                        <SelectContent>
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
                        <SelectTrigger id="assignment-team-authority" className="h-8 w-full text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(authorityLevelLabels).map(([value, label]) => (
                            <SelectItem key={value} value={value} className="text-xs">
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2"><Label htmlFor="assignment-team-reason">Observação (opcional)</Label><Input id="assignment-team-reason" value={teamAssignmentDraft.reason} onChange={(event) => setTeamAssignmentDraft((draft) => ({ ...draft, reason: event.target.value }))} placeholder="Ex.: cobertura de férias" className="h-8 text-xs" /></div>
                    <Button type="submit" size="sm" className="gap-1.5 h-8" disabled={assignUserTeam.isPending || !teamAssignmentDraft.team_id}><Plus className="size-3.5" /> Vincular</Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMemberTeamsQuery.data?.map((membership) => <Badge key={membership.id} variant="secondary" className="gap-1.5">{teams.find((team) => team.id === membership.team_id)?.name || `Equipe #${membership.team_id}`} · {membership.authority_level ? authorityLevelLabels[membership.authority_level] : 'Execução'}<BareButton type="button" className="rounded-full text-muted-foreground transition-colors hover:text-rose-600 dark:hover:text-rose-400" onClick={() => handleRemoveUserTeam(membership.team_id)} disabled={removeUserTeam.isPending} aria-label="Remover vínculo de equipe"><Trash2 className="size-3" /></BareButton></Badge>)}
                    {!selectedMemberTeamsQuery.data?.length && <span className="text-[11px] text-muted-foreground">Nenhuma equipe vinculada pelo módulo novo.</span>}
                  </div>
                </form>

                <form onSubmit={handleAssignUserFunction} className="space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-4">
                  <div className="flex items-center gap-2"><BriefcaseBusiness className="size-4 text-indigo-600 dark:text-indigo-400" /><p className="text-sm font-semibold">Funções profissionais da pessoa</p><span className="text-[11px] text-muted-foreground">(descritivas)</span></div>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-end">
                    <div className="space-y-2">
                      <Label htmlFor="assignment-function">Função</Label>
                      <Select
                        value={functionAssignmentDraft.function_id || '__none__'}
                        onValueChange={(value) => setFunctionAssignmentDraft((draft) => ({ ...draft, function_id: value === '__none__' ? '' : value }))}
                      >
                        <SelectTrigger id="assignment-function" className="h-8 w-full text-xs">
                          <SelectValue placeholder="Selecione uma função" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__" className="text-xs">Selecione uma função</SelectItem>
                          {functions.filter((item) => item.is_active).map((item) => (
                            <SelectItem key={item.id} value={String(item.id)} className="text-xs">
                              {item.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <label className="flex h-8 items-center gap-2 text-xs"><Checkbox checked={functionAssignmentDraft.is_primary} onCheckedChange={(value) => setFunctionAssignmentDraft((draft) => ({ ...draft, is_primary: value === true }))} /> Principal</label>
                    <div className="space-y-2"><Label htmlFor="assignment-function-reason">Observação (opcional)</Label><Input id="assignment-function-reason" value={functionAssignmentDraft.reason} onChange={(event) => setFunctionAssignmentDraft((draft) => ({ ...draft, reason: event.target.value }))} placeholder="Ex.: atua também em operação" className="h-8 text-xs" /></div>
                    <Button type="submit" size="sm" className="gap-1.5 h-8" disabled={assignUserFunction.isPending || !functionAssignmentDraft.function_id}><Plus className="size-3.5" /> Vincular</Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">{selectedMemberFunctionsQuery.data?.map((assignment) => <Badge key={assignment.id} variant={assignment.is_primary ? 'secondary' : 'outline'}>{functions.find((item) => item.id === assignment.function_id)?.name || `Função #${assignment.function_id}`}{assignment.is_primary ? ' · principal' : ''}</Badge>)}{!selectedMemberFunctionsQuery.data?.length && <span className="text-[11px] text-muted-foreground">Nenhuma função profissional vinculada.</span>}</div>
                </form>

                <form onSubmit={handleAssignResponsibility} className="space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-4">
                    <div className="flex items-center gap-2"><GitBranch className="size-4 text-indigo-600 dark:text-indigo-400" /><p className="text-sm font-semibold">Atribuir responsabilidade</p></div>
                    <div className="space-y-2">
                      <Label htmlFor="assignment-responsibility">Responsabilidade</Label>
                      <Select
                        value={responsibilityAssignmentDraft.responsibility_id || '__none__'}
                        onValueChange={(value) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, responsibility_id: value === '__none__' ? '' : value }))}
                      >
                        <SelectTrigger id="assignment-responsibility" className="h-8 w-full text-xs">
                          <SelectValue placeholder="Selecione uma responsabilidade" />
                        </SelectTrigger>
                        <SelectContent>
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
                          <SelectTrigger id="assignment-kind" className="h-8 w-full text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="permanent" className="text-xs">Permanente</SelectItem>
                            <SelectItem value="temporary" className="text-xs">Temporária</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2"><Label htmlFor="assignment-responsibility-end">Fim (opcional)</Label><Input id="assignment-responsibility-end" type="datetime-local" value={responsibilityAssignmentDraft.ends_at} onChange={(event) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, ends_at: event.target.value }))} className="h-8 text-xs" /></div>
                    </div>
                    <div className="space-y-2"><Label htmlFor="assignment-responsibility-start">Início (opcional)</Label><Input id="assignment-responsibility-start" type="datetime-local" value={responsibilityAssignmentDraft.starts_at} onChange={(event) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, starts_at: event.target.value }))} /></div>
                    <div className="space-y-2"><Label htmlFor="assignment-responsibility-reason">Motivo (opcional)</Label><Input id="assignment-responsibility-reason" value={responsibilityAssignmentDraft.reason} onChange={(event) => setResponsibilityAssignmentDraft((draft) => ({ ...draft, reason: event.target.value }))} placeholder="Ex.: responsabilidade principal" /></div>
                    <Button type="submit" size="sm" className="w-full gap-1.5" disabled={assignResponsibility.isPending || !responsibilityAssignmentDraft.responsibility_id}><Plus className="size-3.5" /> Atribuir responsabilidade</Button>
                </form>

                <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-4">
                  <div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-sm font-semibold">Acesso efetivo agora</p><p className="text-[11px] text-muted-foreground">Calculado pelo backend a partir dos vínculos ativos.</p></div><Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={() => selectedMemberAccessQuery.refetch()} disabled={selectedMemberAccessQuery.isFetching}>{selectedMemberAccessQuery.isFetching ? <Spinner size="sm" variant="current" /> : <RefreshCcw className="size-3.5" />} Atualizar</Button></div>
                  {selectedMemberAccessQuery.isLoading ? <div className="flex items-center gap-2 text-xs text-muted-foreground"><Spinner size="sm" variant="muted" /> Calculando...</div> : selectedMemberAccessQuery.isError ? <p className="text-xs text-amber-600 dark:text-amber-400">Não foi possível calcular o acesso desta pessoa.</p> : <>
                    <div className="flex flex-wrap gap-1.5">{Array.from(new Set(selectedMemberAccessQuery.data?.capabilities || [])).map((capability) => <Badge key={capability} variant="secondary" className="text-[10px]">{capabilityDisplayName(capability)}</Badge>)}{!selectedMemberAccessQuery.data?.capabilities.length && <span className="text-xs text-muted-foreground">Nenhuma capacidade nova atribuída.</span>}</div>
                    {!!selectedMemberAccessQuery.data?.grants.length && <div className="mt-4 grid gap-2 sm:grid-cols-2">{selectedMemberAccessQuery.data.grants.map((grant, index) => <div key={`${grant.capability}-${grant.source_type}-${grant.source_id || index}`} className="flex items-start gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2.5 text-[11px]"><Eye className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /><span><span className="block font-semibold">{capabilityDisplayName(grant.capability)}</span><span className="text-muted-foreground">{grantSourceLabel(grant.source_type, grant.source_name)}</span></span></div>)}</div>}
                  </>}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── Aba Equipes (Team Management - Grid 2 Colunas) ── */}
        <TabsContent value="teams" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Gestão de Equipes (Team Management)</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Organize seu workspace em equipes para colaboração, fluxos operacionais e delegação de autoridade.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SearchInput
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                onClear={() => setTeamFilter('')}
                placeholder="Buscar equipe..."
                size="sm"
                wrapperClassName="w-full sm:w-56 shrink-0"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => setNewTeamOpen(true)}
                className="h-8 text-xs gap-1.5 shrink-0"
              >
                <Plus className="size-3.5" /> Criar Equipe
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {teams
              .filter((t) => !teamFilter || t.name.toLowerCase().includes(teamFilter.toLowerCase()))
              .map((team) => {
                const teamMemberships =
                  overviewQuery.data?.team_memberships.filter((m) => m.team_id === team.id && m.is_active) || []
                const teamMembers = teamMemberships
                  .map((m) => members.find((mem) => mem.id === m.user_id))
                  .filter(Boolean)
                const leaderMembership =
                  teamMemberships.find(
                    (m) => m.authority_level === 'director' || m.authority_level === 'management',
                  ) || teamMemberships[0]
                const leader = leaderMembership ? members.find((mem) => mem.id === leaderMembership.user_id) : null

                return (
                  <Card
                    key={team.id}
                    className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h4 className="text-sm font-semibold text-foreground tracking-tight">{team.name}</h4>
                        <p className="text-xs text-muted-foreground line-clamp-2 min-h-[32px]">
                          {team.description || 'Equipe operacional e gestão de fluxos no Pareto ERP.'}
                        </p>
                      </div>
                      <StatusBadge status="active" className="shrink-0">Ativo</StatusBadge>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 text-xs">
                      <div>
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                          Liderança
                        </span>
                        <div className="flex items-center gap-1.5 mt-1 truncate">
                          <div className="size-4 rounded-full bg-zinc-100 dark:bg-[#18181b] text-[9px] font-mono font-bold flex items-center justify-center shrink-0 border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                            {leader?.avatar_base64 ? (
                              <img
                                src={leader.avatar_base64}
                                alt={leader.full_name || 'Líder'}
                                className="size-full object-cover"
                              />
                            ) : leader ? (
                              initials(leader.full_name)
                            ) : (
                              '—'
                            )}
                          </div>
                          <span className="font-medium text-foreground truncate text-xs">
                            {leader?.full_name || 'A definir'}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                          Integrantes
                        </span>
                        <div className="flex items-center gap-1 mt-1">
                          <div className="flex -space-x-1.5 overflow-hidden">
                            {teamMembers.slice(0, 3).map((tm, idx) => (
                              <div
                                key={idx}
                                className="inline-block size-5 rounded-full ring-1 ring-white dark:ring-[#131316] bg-zinc-100 dark:bg-[#18181b] text-[9px] font-mono font-bold flex items-center justify-center text-foreground overflow-hidden"
                                title={tm?.full_name ? tm.full_name : undefined}
                              >
                                {tm?.avatar_base64 ? (
                                  <img
                                    src={tm.avatar_base64}
                                    alt={tm.full_name || ''}
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  initials(tm?.full_name || '')
                                )}
                              </div>
                            ))}
                          </div>
                          {teamMembers.length > 3 && (
                            <span className="text-[10px] font-mono tabular-nums font-medium text-muted-foreground">
                              +{teamMembers.length - 3}
                            </span>
                          )}
                          <span className="text-[11px] font-mono tabular-nums text-muted-foreground ml-1">
                            ({teamMembers.length})
                          </span>
                        </div>
                      </div>
                    </div>
                  </Card>
                )
              })}
            {teams.length === 0 && (
              <div className="card-surface-elevated col-span-2 p-8 text-center text-xs text-muted-foreground border border-dashed border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-zinc-50/70 dark:bg-[#18181b]">
                Nenhuma equipe cadastrada ainda. Clique em &quot;Criar Equipe&quot; para começar.
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="functions" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-foreground">Funções profissionais</h2>
              <p className="text-xs text-muted-foreground">Contexto organizacional; função não concede acesso sozinha.</p>
            </div>
            <Button size="sm" className="gap-1.5" onClick={() => setFunctionFormOpen((open) => !open)}><Plus className="size-3.5" /> Nova função</Button>
          </div>

          {functionFormOpen && (
            <Card className="rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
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
            {functions.map((item) => {
              const assignedUserIds = overviewQuery.data?.function_assignments
                .filter((fa) => fa.function_id === item.id && fa.is_active)
                .map((fa) => fa.user_id) || []
              const assignedMembers = members.filter((m) => assignedUserIds.includes(m.id))

              return (
                <Card key={item.id} className={cn('rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs', !item.is_active && 'opacity-60')}>
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-foreground">{item.name}</p>
                      <Badge variant={item.is_active ? 'secondary' : 'outline'}>{item.is_active ? 'Ativa' : 'Inativa'}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 text-[11px]">
                      <span className="text-muted-foreground mr-1 font-mono tabular-nums">Colaboradores ({assignedMembers.length}):</span>
                      {assignedMembers.map((m) => (
                        <Badge key={m.id} variant="secondary" className="text-[10px] font-normal py-0 px-1.5 h-5">
                          {m.full_name || m.email}
                        </Badge>
                      ))}
                      {assignedMembers.length === 0 && (
                        <span className="italic text-muted-foreground">Ninguém vinculado</span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
            {functions.length === 0 && (
              <Card className="md:col-span-2 rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <CardContent className="p-8 text-center text-xs text-muted-foreground">Nenhuma função criada ainda.</CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="responsibilities" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-base font-semibold tracking-tight text-foreground">Responsabilidades redistribuíveis</h2><p className="text-xs text-muted-foreground">A unidade que pode ser compartilhada ou coberta durante ausências.</p></div>
            <Button size="sm" className="gap-1.5" onClick={() => setResponsibilityFormOpen((open) => !open)}><Plus className="size-3.5" /> Nova responsabilidade</Button>
          </div>

          <Card className="rounded-xl border-indigo-500/25 bg-indigo-500/[0.025] shadow-xs">
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <SlidersHorizontal className="size-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Configuração rápida recomendada</p>
                  <p className="mt-1 max-w-2xl text-[11px] text-muted-foreground">
                    Cria o catálogo operacional com as ações que o Pareto já protege hoje. Funções de supervisão, gerência e diretoria continuam concedendo seus poderes automaticamente pelo time.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="secondary" className="font-mono tabular-nums">{availableResponsibilityPresets.length} modelos reais</Badge>
                    <Badge variant={missingResponsibilityPresets.length ? 'outline' : 'secondary'} className="font-mono tabular-nums">{missingResponsibilityPresets.length ? `${missingResponsibilityPresets.length} pendentes` : 'Catálogo completo'}</Badge>
                  </div>
                  {missingResponsibilityPresets.length > 0 && (
                    <details className="mt-2 text-[11px]">
                      <summary className="cursor-pointer font-medium text-indigo-600 dark:text-indigo-400">Ver o que será criado</summary>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {missingResponsibilityPresets.map((preset) => <Badge key={preset.id} variant="outline" className="font-normal">{preset.name}</Badge>)}
                      </div>
                    </details>
                  )}
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                className="shrink-0 gap-1.5"
                onClick={handleCreateRecommendedCatalog}
                disabled={recommendedCatalogPending || createResponsibility.isPending || missingResponsibilityPresets.length === 0}
              >
                {recommendedCatalogPending ? <Spinner size="sm" variant="current" /> : missingResponsibilityPresets.length ? <SlidersHorizontal className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                {missingResponsibilityPresets.length ? 'Criar catálogo recomendado' : 'Catálogo pronto'}
              </Button>
            </CardContent>
          </Card>

          {responsibilityFormOpen && (
            <Card className="rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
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
                        <SelectContent>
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

          <div className="grid gap-3 md:grid-cols-2">
            {responsibilities.map((item) => {
              const assignedUserIds = overviewQuery.data?.responsibility_assignments
                .filter((ra) => ra.responsibility_id === item.id && ra.is_active)
                .map((ra) => ra.user_id) || []
              const assignedMembers = members.filter((m) => assignedUserIds.includes(m.id))

              return (
                <Card key={item.id} className={cn('rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs', !item.is_active && 'opacity-60')}>
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-foreground">{item.name}</p>
                      <Badge variant="secondary" className="font-mono tabular-nums">{item.capability_ids.length} permissões</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 text-[11px]">
                      <span className="text-muted-foreground mr-1 font-mono tabular-nums">Atribuída a ({assignedMembers.length}):</span>
                      {assignedMembers.map((m) => (
                        <Badge key={m.id} variant="outline" className="text-[10px] font-normal py-0 px-1.5 h-5 bg-zinc-50/70 dark:bg-[#18181b]">
                          {m.full_name || m.email}
                        </Badge>
                      ))}
                      {assignedMembers.length === 0 && (
                        <span className="italic text-muted-foreground">Ninguém atribuído</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.capability_ids.map((id) => {
                        const capability = capabilityById.get(id)
                        return <Badge key={id} variant="secondary" className="text-[10px]">{capability ? capabilityDisplayName(capability.key) : 'Capacidade indisponível'}</Badge>
                      })}
                    </div>
                  </CardContent>
                  <CardContent className="px-4 pb-4 pt-0">
                    <ResponsibilityChecklistTemplateEditor responsibilityId={item.id} responsibilityName={item.name} />
                  </CardContent>
                </Card>
              )
            })}
            {responsibilities.length === 0 && (
              <Card className="md:col-span-2 rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <CardContent className="p-8 text-center text-xs text-muted-foreground">Nenhuma responsabilidade criada ainda.</CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="coverage" className="space-y-4">
          <Card className="rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock3 className="size-4 text-indigo-600 dark:text-indigo-400" />
                    Coberturas temporárias
                  </CardTitle>
                  <CardDescription className="mt-1">Monte uma prévia de distribuição para férias, afastamentos ou picos e só ative depois da revisão.</CardDescription>
                </div>
                <Badge variant="secondary" className="hidden gap-1 text-[10px] sm:inline-flex"><CalendarDays className="size-3" /> Expira automaticamente</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCoverage} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-2 lg:col-span-2">
                    <Label htmlFor="coverage-absent">Pessoa ausente</Label>
                    <Select
                      value={coverageDraft.absent_user_id || '__none__'}
                      onValueChange={(value) => setCoverageDraft((draft) => ({ ...draft, absent_user_id: value === '__none__' ? '' : value }))}
                    >
                      <SelectTrigger id="coverage-absent" className="h-8 w-full text-xs">
                        <SelectValue placeholder="Selecione uma pessoa" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Selecione uma pessoa</SelectItem>
                        {members.map((member) => (
                          <SelectItem key={member.id} value={member.id}>{member.full_name || member.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label htmlFor="coverage-start">Início</Label><Input id="coverage-start" type="datetime-local" value={coverageDraft.starts_at} onChange={(event) => setCoverageDraft((draft) => ({ ...draft, starts_at: event.target.value }))} required className="h-8 text-xs font-mono tabular-nums" /></div>
                  <div className="space-y-2"><Label htmlFor="coverage-end">Fim</Label><Input id="coverage-end" type="datetime-local" value={coverageDraft.ends_at} onChange={(event) => setCoverageDraft((draft) => ({ ...draft, ends_at: event.target.value }))} required className="h-8 text-xs font-mono tabular-nums" /></div>
                </div>
                <div className="space-y-2"><Label htmlFor="coverage-reason">Motivo (opcional)</Label><Input id="coverage-reason" value={coverageDraft.reason} onChange={(event) => setCoverageDraft((draft) => ({ ...draft, reason: event.target.value }))} placeholder="Ex.: férias do responsável por etiquetas" className="h-8 text-xs" /></div>

                <div className="card-surface-elevated space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"><div><p className="text-sm font-semibold text-foreground">Distribuição de responsabilidades</p><p className="text-[11px] text-muted-foreground">Uma responsabilidade pode ser compartilhada entre várias pessoas.</p></div><Button type="button" variant="outline" size="sm" className="gap-1.5 h-8" onClick={addCoverageAssignment}><Plus className="size-3.5" /> Adicionar linha</Button></div>
                  {coverageDraft.assignments.map((assignment, index) => (
                    <div key={`${index}-${assignment.responsibility_id}`} className="grid gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_150px_auto] sm:items-end">
                      <div className="space-y-2">
                        <Label htmlFor={`coverage-responsibility-${index}`}>Responsabilidade</Label>
                        <Select
                          value={assignment.responsibility_id || '__none__'}
                          onValueChange={(value) => updateCoverageAssignment(index, { responsibility_id: value === '__none__' ? '' : value })}
                        >
                          <SelectTrigger id={`coverage-responsibility-${index}`} className="h-8 w-full text-xs">
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">Selecione</SelectItem>
                            {responsibilities.filter((item) => item.is_active).map((item) => (
                              <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`coverage-target-${index}`}>Cobertura</Label>
                        <Select
                          value={assignment.target_user_id || '__none__'}
                          onValueChange={(value) => updateCoverageAssignment(index, { target_user_id: value === '__none__' ? '' : value })}
                        >
                          <SelectTrigger id={`coverage-target-${index}`} className="h-8 w-full text-xs">
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">Selecione</SelectItem>
                            {members.filter((member) => member.id !== coverageDraft.absent_user_id).map((member) => (
                              <SelectItem key={member.id} value={member.id}>{member.full_name || member.email}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`coverage-mode-${index}`}>Modo</Label>
                        <Select
                          value={assignment.mode}
                          onValueChange={(value) => updateCoverageAssignment(index, { mode: value as CoverageDraftAssignment['mode'] })}
                        >
                          <SelectTrigger id={`coverage-mode-${index}`} className="h-8 w-full text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="share">Compartilhar</SelectItem>
                            <SelectItem value="replace">Substituir</SelectItem>
                            <SelectItem value="read_only">Somente ler</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400" onClick={() => removeCoverageAssignment(index)} aria-label="Remover linha"><X className="size-4" /></Button>
                    </div>
                  ))}
                  {!coverageDraft.assignments.length && <div className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-5 text-center text-xs text-muted-foreground">Adicione pelo menos uma responsabilidade para gerar a prévia.</div>}
                </div>

                <div className="flex flex-col justify-end gap-2 sm:flex-row"><Button type="submit" className="gap-1.5" disabled={createCoverage.isPending || !coverageDraft.absent_user_id || !coverageDraft.assignments.length}>{createCoverage.isPending ? <Spinner size="sm" variant="current" /> : <CheckCircle2 className="size-3.5" />} Criar prévia</Button></div>
              </form>
            </CardContent>
          </Card>

          {lastCoverage && (
            <Card className="rounded-xl border-indigo-500/25 bg-indigo-500/[0.025] shadow-xs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-4 text-indigo-600 dark:text-indigo-400" />
                  Prévia pronta para revisão
                </CardTitle>
                <CardDescription className="font-mono tabular-nums">Plano #{lastCoverage.id} · {formatDate(lastCoverage.starts_at)} até {formatDate(lastCoverage.ends_at)} · {lastCoverage.assignments.length} distribuição(ões)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  {lastCoverage.assignments.map((assignment, index) => (
                    <div key={`${assignment.responsibility_id}-${assignment.target_user_id}-${index}`} className="flex flex-col gap-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                      <span className="font-medium text-foreground">{responsibilities.find((item) => item.id === assignment.responsibility_id)?.name || `Responsabilidade #${assignment.responsibility_id}`}</span>
                      <span className="text-muted-foreground">→ {members.find((member) => member.id === assignment.target_user_id)?.full_name || assignment.target_user_id} · {assignment.mode === 'share' ? 'Compartilhar' : assignment.mode === 'replace' ? 'Substituir' : 'Somente ler'}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col justify-between gap-3 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 sm:flex-row sm:items-center">
                  <span className="text-xs text-muted-foreground">Status: <strong className="text-foreground">{lastCoverage.status === 'active' ? 'Ativa' : 'Rascunho'}</strong></span>
                  <Button type="button" size="sm" className="gap-1.5" onClick={handleActivateCoverage} disabled={lastCoverage.status === 'active' || activateCoverage.isPending}>
                    {activateCoverage.isPending && <Spinner size="sm" variant="current" />}
                    {lastCoverage.status === 'active' ? 'Cobertura ativa' : 'Ativar cobertura'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <CardHeader><CardTitle className="text-base">Histórico recente</CardTitle><CardDescription>Planos anteriores ficam registrados para consulta e auditoria.</CardDescription></CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {coveragePlans.slice(0, 8).map((plan) => (
                  <div key={plan.id} className="flex flex-col gap-2 px-6 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold text-foreground">{members.find((member) => member.id === plan.absent_user_id)?.full_name || plan.absent_user_id}</p>
                      <p className="text-[11px] font-mono tabular-nums text-muted-foreground">{formatDate(plan.starts_at)} até {formatDate(plan.ends_at)} · {plan.assignments.length} distribuição(ões)</p>
                    </div>
                    <Badge variant={plan.status === 'active' ? 'secondary' : 'outline'}>{plan.status === 'active' ? 'Ativa' : plan.status === 'draft' ? 'Rascunho' : plan.status}</Badge>
                  </div>
                ))}
                {coveragePlans.length === 0 && <div className="p-8 text-center text-xs text-muted-foreground">Nenhum plano de cobertura registrado.</div>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── Dialog para Criar Nova Equipe ── */}
      <Dialog open={newTeamOpen} onOpenChange={setNewTeamOpen}>
        <DialogContent className="sm:max-w-md rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold tracking-tight">Criar Nova Equipe</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTeamSubmit} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label htmlFor="team_name" className="text-xs font-medium text-foreground">
                Nome da Equipe
              </Label>
              <Input
                id="team_name"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Ex: Comercial Sul"
                className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="team_desc" className="text-xs font-medium text-foreground">
                Descrição / Atribuições
              </Label>
              <Input
                id="team_desc"
                value={newTeamDesc}
                onChange={(e) => setNewTeamDesc(e.target.value)}
                placeholder="Ex: Responsável pelas operações comerciais da região sul"
                className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80"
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
    </div>
  )
}
