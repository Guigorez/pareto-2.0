'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  Container,
  Info,
  RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'

import { getOperations } from '@/api/purchase'
import { useUserContext } from '@/context/UserContext'
import { ImportContainerMiniArtwork } from '@/features/compras/aurora/ImportContainerLoadSvg'
import {
  computeOperationSegments,
  type ImportSkuSegment,
} from '@/features/compras/aurora/import-metrics'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { useTranslation } from '@/hooks/use-translation'
import { Spinner } from '@/components/ui/spinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import mobile from './admin-mobile.module.css'

type ContainerModel = {
  key: string
  label: string
  kind: string
  configDescription: string
  nominal: number
}

type OperationOption = {
  id: number
  label: string
  segments: ImportSkuSegment[]
  totalCbm: number
}

const CONTAINER_MODELS: ContainerModel[] = [
  {
    key: 'cbm_20dry',
    label: "20' Dry",
    kind: 'Carga seca',
    configDescription: 'Carga seca padrão',
    nominal: 33.2,
  },
  {
    key: 'cbm_40std',
    label: "40' Standard",
    kind: 'Carga seca',
    configDescription: 'Carga seca standard',
    nominal: 67.7,
  },
  {
    key: 'cbm_40hc',
    label: "40' High Cube",
    kind: 'Maior altura',
    configDescription: 'Maior altura cúbica útil',
    nominal: 76.3,
  },
  {
    key: 'cbm_40nor',
    label: "40' NOR",
    kind: 'Reefer desativado',
    configDescription: 'Reefer desativado p/ carga seca',
    nominal: 60,
  },
  {
    key: 'cbm_20reefer',
    label: "20' Reefer",
    kind: 'Refrigerado',
    configDescription: 'Carga refrigerada pequena',
    nominal: 28.3,
  },
  {
    key: 'cbm_40reefer',
    label: "40' Reefer",
    kind: 'Refrigerado',
    configDescription: 'Carga refrigerada grande',
    nominal: 59.3,
  },
]

const DEFAULT_MODEL_KEY = 'cbm_40hc'

const sectionTitleClass =
  'text-[18px] font-semibold leading-tight tracking-[-0.035em] text-[var(--aurora-ink)]'

const PARETO_EASE_CLASS = 'ease-[cubic-bezier(0.22,1,0.36,1)]'
const tactilePressClass = `transition-[background-color,color,border-color,box-shadow,transform,opacity] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97]`

const primaryButtonClass =
  `inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] bg-[var(--aurora-purple)] px-3.5 text-[13px] font-medium text-[var(--aurora-canvas)] ${tactilePressClass} outline-none hover:bg-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45`

const accentButtonClass =
  `group inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-0 bg-transparent px-1.5 text-[13px] font-medium text-[var(--aurora-deep)] ${tactilePressClass} outline-none hover:bg-[var(--aurora-tint)] hover:text-[var(--aurora-purple)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45`

const numberFormatter2 = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const numberFormatter1 = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
})

function formatCbmNumber(value: number): string {
  return numberFormatter2.format(Number.isFinite(value) ? value : 0)
}

function formatNominal(value: number): string {
  return numberFormatter1.format(Number.isFinite(value) ? value : 0)
}

function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return `${percentFormatter.format(safe)}%`
}

function buildContainerMap(
  configs: Array<{ key: string; value: string }> | undefined
): Record<string, string> {
  const map: Record<string, string> = {}
  CONTAINER_MODELS.forEach((model) => {
    const match = configs?.find((config) => config.key === model.key)
    const saved = match?.value?.trim()
    map[model.key] = saved ? saved : String(model.nominal)
  })
  return map
}

function parseCapacity(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseFloat((raw ?? '').replace(',', '.'))
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  return fallback
}

export function ImportacaoSettings() {
  const { t } = useTranslation()
  const { activeCompanySlug } = useUserContext()
  const { data: configs, isLoading } = useAppConfigs()
  const updateConfig = useUpdateConfig()

  const [localContainers, setLocalContainers] = useState<Record<string, string>>({})
  const [baselineContainers, setBaselineContainers] = useState<Record<string, string>>({})
  const [selectedModelKey, setSelectedModelKey] = useState(DEFAULT_MODEL_KEY)
  const [selectedOperationId, setSelectedOperationId] = useState('')
  const [isSavingContainers, setIsSavingContainers] = useState(false)

  const { data: operations, isLoading: isLoadingOperations } = useQuery({
    queryKey: ['import-operations', activeCompanySlug],
    queryFn: () => getOperations(),
    staleTime: 1000 * 60,
  })

  useEffect(() => {
    if (isLoading) return
    const next = buildContainerMap(configs)
    setLocalContainers(next)
    setBaselineContainers(next)
  }, [configs, isLoading])

  const operationOptions = useMemo<OperationOption[]>(() => {
    const list = Array.isArray(operations) ? operations : []
    return list.map((operation) => {
      const { segments, totalCbm } = computeOperationSegments(operation)
      const name =
        operation.name?.trim() || `Embarque #${operation.id}`
      const code =
        operation.invoice_number?.trim() &&
        !name.toLowerCase().includes(operation.invoice_number.trim().toLowerCase())
          ? ` · ${operation.invoice_number.trim()}`
          : ''
      return {
        id: operation.id,
        label: `${name}${code}`,
        segments,
        totalCbm,
      }
    })
  }, [operations])

  useEffect(() => {
    if (operationOptions.length === 0) {
      setSelectedOperationId('')
      return
    }
    setSelectedOperationId((current) => {
      if (current && operationOptions.some((option) => String(option.id) === current)) {
        return current
      }
      const preferred =
        operationOptions.find((option) => option.totalCbm > 0) ?? operationOptions[0]
      return String(preferred.id)
    })
  }, [operationOptions])

  const selectedOperation = useMemo(
    () => operationOptions.find((option) => String(option.id) === selectedOperationId),
    [operationOptions, selectedOperationId]
  )

  const selectedModel =
    CONTAINER_MODELS.find((model) => model.key === selectedModelKey) ??
    CONTAINER_MODELS[2]

  const capacity = parseCapacity(
    localContainers[selectedModel.key],
    selectedModel.nominal
  )
  const loadCbm = selectedOperation?.totalCbm ?? 0
  const segments = selectedOperation?.segments ?? []
  const occupancy = capacity > 0 ? (loadCbm * 100) / capacity : 0
  const freeCbm = capacity - loadCbm
  const isOverCapacity = freeCbm < 0
  const isNearCapacity = !isOverCapacity && occupancy > 95

  const isDirty = useMemo(
    () =>
      CONTAINER_MODELS.some(
        (model) =>
          (localContainers[model.key] ?? '') !==
          (baselineContainers[model.key] ?? '')
      ),
    [localContainers, baselineContainers]
  )

  const handleContainerChange = (key: string, value: string) => {
    setSelectedModelKey(key)
    setLocalContainers((prev) => ({ ...prev, [key]: value }))
  }

  const handleRestoreDefaults = () => {
    const defaults: Record<string, string> = {}
    CONTAINER_MODELS.forEach((model) => {
      defaults[model.key] = String(model.nominal)
    })
    setLocalContainers(defaults)
  }

  const handleSaveContainers = async () => {
    try {
      setIsSavingContainers(true)
      const snapshot = { ...localContainers }
      await Promise.all(
        CONTAINER_MODELS.map((model) =>
          updateConfig.mutateAsync({
            key: model.key,
            value: snapshot[model.key] || '0',
            description: model.configDescription,
          })
        )
      )
      setBaselineContainers(snapshot)
      toast.success('Capacidades dos contêineres salvas com sucesso.')
    } catch {
      toast.error(
        (t('settingsModules.importacao.error') as string) ||
          'Erro ao salvar capacidades'
      )
    } finally {
      setIsSavingContainers(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-xs text-[var(--aurora-muted)]">
        <Spinner size="md" variant="muted" />
        <span>Carregando parâmetros de importação...</span>
      </div>
    )
  }

  const occupancyBadgeClass = isOverCapacity
    ? 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300'
    : isNearCapacity
      ? 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300'
      : 'bg-[var(--aurora-mint)] text-[var(--aurora-green)]'

  const progressBarClass = isOverCapacity
    ? 'bg-rose-500 dark:bg-rose-400'
    : isNearCapacity
      ? 'bg-amber-500 dark:bg-amber-300'
      : 'bg-[var(--aurora-green)]'

  const progressWidth = Math.max(0, Math.min(100, occupancy))

  return (
    <div className={cn('font-sans text-[13px] text-[var(--aurora-ink)]', mobile.root)}>
      <div className="grid grid-cols-1 gap-7 pb-2 pt-1 md:grid-cols-2 lg:gap-10">
        {/* ── Coluna esquerda: Volume por modelo ── */}
        <section className="min-w-0 motion-safe:animate-slide-up">
          <div className="mb-[18px] flex min-h-[30px] flex-wrap items-center justify-between gap-3">
            <h2 className={sectionTitleClass}>Volume por modelo</h2>
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className={cn(accentButtonClass, mobile.actionButton)}
            >
              <RotateCcw className={cn('h-[15px] w-[15px] transition-transform duration-300', PARETO_EASE_CLASS, 'group-hover:-rotate-45 group-active:-rotate-90')} aria-hidden="true" />
              Restaurar
            </button>
          </div>

          <div className="grid gap-1">
            {CONTAINER_MODELS.map((model, index) => {
              const selected = model.key === selectedModelKey
              return (
                <div
                  key={model.key}
                  onClick={() => setSelectedModelKey(model.key)}
                  style={{ animationDelay: `${index * 45}ms` }}
                  className={cn(
                    `flex items-center justify-between gap-3 rounded-[9px] px-3 py-2.5 motion-safe:animate-slide-up transition-[background-color,transform,box-shadow] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.995]`,
                    selected
                      ? 'bg-[var(--aurora-tint)]'
                      : 'bg-transparent hover:bg-[var(--aurora-hover)]',
                    mobile.modelRow
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedModelKey(model.key)}
                    aria-pressed={selected}
                    title={`Comparar ${model.label}`}
                    className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]"
                  >
                    <Container
                      className={cn(
                        `h-[19px] w-[19px] shrink-0 transition-[color,transform] duration-300 ${PARETO_EASE_CLASS} group-hover:scale-110 group-active:scale-95`,
                        selected
                          ? 'scale-105 text-[var(--aurora-deep)]'
                          : 'text-[var(--aurora-muted)] group-hover:text-[var(--aurora-deep)]'
                      )}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="grid min-w-0 gap-0.5">
                      <b
                        className={cn(
                          `truncate text-[13.5px] leading-snug font-semibold tracking-[-0.015em] transition-colors duration-200 ${PARETO_EASE_CLASS}`,
                          selected
                            ? 'text-[var(--aurora-deep)]'
                            : 'text-[var(--aurora-ink)] group-hover:text-[var(--aurora-deep)]'
                        )}
                      >
                        {model.label}
                      </b>
                      <small
                        className={cn(
                          `truncate text-[11.5px] leading-snug font-normal transition-colors duration-200 ${PARETO_EASE_CLASS}`,
                          selected
                            ? 'text-[var(--aurora-deep)] opacity-80'
                            : 'text-[var(--aurora-muted)]'
                        )}
                      >
                        {model.kind} · {formatNominal(model.nominal)} m³
                      </small>
                    </span>
                  </button>

                  <label
                    className={cn(
                      `flex h-9 w-[42%] max-w-[116px] min-w-[92px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 shadow-[0_1px_2px_#25164008] transition-[border-color,box-shadow] duration-200 ${PARETO_EASE_CLASS} focus-within:border-[var(--aurora-purple)] focus-within:shadow-[0_0_0_3px_var(--aurora-tint)]`,
                      mobile.modelInput
                    )}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className="shrink-0 text-xs font-normal text-[var(--aurora-muted)]">
                      m³
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.1"
                      value={localContainers[model.key] ?? ''}
                      placeholder={String(model.nominal)}
                      aria-label={`Volume de ${model.label}`}
                      onChange={(event) =>
                        handleContainerChange(model.key, event.target.value)
                      }
                      onFocus={() => setSelectedModelKey(model.key)}
                      className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-right text-[13px] font-medium text-[var(--aurora-ink)] tabular-nums outline-none [appearance:textfield] placeholder:text-[var(--aurora-soft)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </label>
                </div>
              )
            })}
          </div>

          {(isDirty || isSavingContainers) && (
            <div className="mt-4 flex justify-end motion-safe:animate-slide-up">
              <button
                type="button"
                onClick={handleSaveContainers}
                disabled={isSavingContainers}
                className={cn(primaryButtonClass, 'group/save', mobile.actionButton, mobile.fullWidth)}
              >
                {isSavingContainers ? (
                  <Spinner size="sm" variant="current" />
                ) : (
                  <>
                    Salvar alterações
                    <ArrowRight className={cn('h-[15px] w-[15px] transition-transform duration-300', PARETO_EASE_CLASS, 'group-hover/save:translate-x-0.5')} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          )}
        </section>

        {/* ── Coluna direita: Comparar carga ── */}
        <section className="min-w-0 motion-safe:animate-slide-up [animation-delay:70ms]">
          <div className={cn('mb-[18px] flex min-h-[30px] items-center justify-between gap-3', mobile.compareHead)}>
            <h2 className={sectionTitleClass}>Comparar carga</h2>
            <Select
              value={selectedOperationId}
              onValueChange={setSelectedOperationId}
              disabled={operationOptions.length === 0 || isLoadingOperations}
            >
              <SelectTrigger
                size="sm"
                aria-label="Selecionar embarque para comparar"
                className={cn(
                  'h-8 min-h-8 w-auto min-w-[168px] max-w-[240px] shrink-0 rounded-lg border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-xs font-medium text-[var(--aurora-ink)] shadow-[0_1px_2px_#211e3010] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover)] data-[state=open]:bg-[var(--aurora-hover)] [&_svg]:text-[var(--aurora-muted)]',
                  mobile.compareSelect
                )}
              >
                <SelectValue
                  placeholder={
                    isLoadingOperations ? 'Carregando...' : 'Sem embarques'
                  }
                />
              </SelectTrigger>
              <SelectContent className={cn('border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)]', mobile.selectContent)}>
                {operationOptions.map((option) => (
                  <SelectItem
                    key={option.id}
                    value={String(option.id)}
                    className="text-xs text-[var(--aurora-ink)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-deep)] data-[state=checked]:text-[var(--aurora-deep)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{option.label}</span>
                      <span className="shrink-0 text-[11px] text-[var(--aurora-muted)] tabular-nums">
                        {formatCbmNumber(option.totalCbm)} m³
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className={cn('my-4 flex h-[clamp(150px,17.4cqw,208px)] items-center justify-center sm:my-5 motion-safe:animate-pop-in [animation-delay:140ms]', mobile.containerArt)}>
            <ImportContainerMiniArtwork
              segments={segments}
              totalCbm={loadCbm}
              className="h-full w-full"
            />
          </div>

          <div className="min-w-0 motion-safe:animate-enter-smooth [animation-delay:120ms]">
            <b className="block text-[15px] leading-snug font-semibold tracking-[-0.02em] text-[var(--aurora-ink)]">
              {selectedModel.label}
            </b>

            <div className="mb-3 mt-2 flex items-center justify-between gap-3 text-[13px]">
              <span className="min-w-0 tabular-nums text-[var(--aurora-ink)]">
                {formatCbmNumber(loadCbm)} de {formatCbmNumber(capacity)} m³
              </span>
              <span
                className={cn(
                  `inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-medium whitespace-nowrap tabular-nums transition-colors duration-300 ${PARETO_EASE_CLASS}`,
                  occupancyBadgeClass
                )}
              >
                {formatPercent(occupancy)}
              </span>
            </div>

            <span
              className="block h-1.5 w-full overflow-hidden rounded-full bg-[var(--aurora-neutral)]"
              role="progressbar"
              aria-label="Ocupação do contêiner"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressWidth)}
            >
              <span
                className={cn(
                  'block h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                  progressBarClass
                )}
                style={{ width: `${progressWidth}%` }}
              />
            </span>

            <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--aurora-muted)]">
              {isOverCapacity
                ? `${formatCbmNumber(Math.abs(freeCbm))} m³ de excedente`
                : `${formatCbmNumber(freeCbm)} m³ livres`}
            </p>

            {!selectedOperation && !isLoadingOperations && (
              <p className="mt-1 text-[12px] leading-relaxed text-[var(--aurora-muted)]">
                Nenhum embarque disponível para comparar.
              </p>
            )}

            <div className="mt-3">
              <Link
                href="/compras/planejamento"
                className={cn(
                  `group/link inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-[var(--aurora-deep)] outline-none transition-colors duration-200 ${PARETO_EASE_CLASS} hover:text-[var(--aurora-purple)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]`,
                  mobile.inlineLink
                )}
              >
                Abrir manifesto
                <ArrowUpRight className={cn('h-[14px] w-[14px] transition-transform duration-300', PARETO_EASE_CLASS, 'group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5')} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>

      <p className="mt-4 flex items-start gap-2 border-t border-[var(--aurora-line)] pt-4 text-[12.5px] leading-relaxed text-[var(--aurora-muted)] motion-safe:animate-enter-smooth [animation-delay:200ms]">
        <Info
          className="mt-0.5 h-3.5 w-3.5 shrink-0"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>
          A comparação considera apenas o volume declarado da carga selecionada. Os
          campos começam com os volumes nominais do Pareto; os ajustes são salvos nas
          configurações da empresa e não alteram o embarque.
        </span>
      </p>
    </div>
  )
}
