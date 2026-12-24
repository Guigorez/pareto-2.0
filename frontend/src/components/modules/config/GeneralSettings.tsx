'use client'

import { useState, useEffect, useRef, useMemo, type CSSProperties } from 'react'
import { Spinner } from '@/components/ui/spinner'
import { ArrowRight, Building2, Check, FileText, ImageIcon, Info, Mail, Plus, Save, Trash2, Upload } from 'lucide-react'
import { useAppConfigs, useUpdateConfigsBatch } from '@/hooks/use-app-config'
import { DesktopUpdateCard } from '@/features/desktop/DesktopUpdateCard'
import { useTranslation } from '@/hooks/use-translation'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import mobile from './admin-mobile.module.css'

const sectionTitleClass =
  'text-[18px] font-semibold leading-tight tracking-[-0.035em] text-[var(--aurora-ink)]'

const fieldLabelClass = 'text-[12.5px] font-medium text-[var(--aurora-muted)]'

const fieldControlClass = cn(
  'h-[38px] w-full min-w-0 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-[13px] font-normal text-[var(--aurora-ink)] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--aurora-soft)] focus:border-[var(--aurora-purple)] focus:shadow-[0_0_0_3px_var(--aurora-tint)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--aurora-hover)] disabled:text-[var(--aurora-muted)]',
  mobile.field
)

const plainButtonClass =
  'inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-[13px] text-[13px] font-medium text-[var(--aurora-ink)] shadow-[0_1px_2px_#211e3010] transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] active:duration-100 outline-none hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100'

const primaryButtonClass =
  'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] bg-[var(--aurora-purple)] px-3.5 text-[13px] font-medium text-[var(--aurora-canvas)] transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] active:duration-100 outline-none hover:bg-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100'

interface BrandPalette {
  label: string
  ink: string
  mid: string
  light: string
}

const BRAND_PALETTES: BrandPalette[] = [
  { label: 'Ameixa', ink: '#453661', mid: '#9c7cd5', light: '#ffb28e' },
  { label: 'Verde', ink: '#1d4a3f', mid: '#3f9c7a', light: '#ecd69d' },
  { label: 'Terracota', ink: '#793d50', mid: '#d67568', light: '#ffd08e' },
  { label: 'Azul', ink: '#223662', mid: '#6784ce', light: '#bfe1ef' },
]

interface ExpandableItem {
  label: string
  value: string
}

function ExpandableField({
  title,
  subtitle,
  icon: Icon,
  configPrefix,
  configs,
  onSave,
  placeholderValue,
  resetToken,
}: {
  title: string
  subtitle: string
  icon: React.ComponentType<{ className?: string }>
  configPrefix: string
  configs: Record<string, string>
  onSave: (items: ExpandableItem[]) => Promise<void>
  placeholderValue: string
  resetToken: number
}) {
  const { t } = useTranslation()
  const [items, setItems] = useState<ExpandableItem[]>([])
  const [saving, setSaving] = useState(false)
  const configsRef = useRef(configs)

  const configKeysSignature = useMemo(() => {
    const relevant: string[] = []
    for (let i = 0; i < 10; i++) {
      relevant.push(configs[`${configPrefix}_${i}_value`] || '')
      relevant.push(configs[`${configPrefix}_${i}_label`] || '')
    }
    return relevant.join(';')
  }, [configs, configPrefix])

  useEffect(() => {
    configsRef.current = configs
  }, [configs])

  useEffect(() => {
    const current = configsRef.current
    const loaded: ExpandableItem[] = []
    for (let i = 0; i < 10; i++) {
      const val = current[`${configPrefix}_${i}_value`]
      if (val !== undefined && val !== '') {
        loaded.push({
          label: current[`${configPrefix}_${i}_label`] || '',
          value: val,
        })
      }
    }
    if (loaded.length === 0) {
      loaded.push({ label: (t('settingsModules.general.main') as string) || 'Principal', value: '' })
    }
    setItems(loaded)
  }, [configKeysSignature, configPrefix, t, resetToken])

  const addItem = () => {
    setItems((prev) => [...prev, { label: '', value: '' }])
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      setItems([{ label: 'Principal', value: '' }])
      return
    }
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const updateItem = (index: number, field: 'label' | 'value', val: string) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: val } : item)))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(items)
      toast.success(`${title} atualizado com sucesso`)
    } catch {
      toast.error(`Erro ao salvar ${title}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={cn('rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-4', mobile.expandableCard, mobile.sectionEnter)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold tracking-[-0.02em] text-[var(--aurora-ink)]">
            <Icon className="h-4 w-4 shrink-0 text-[var(--aurora-muted)]" />
            {title}
          </h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--aurora-muted)]">
            {subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={addItem}
          className={cn(`${plainButtonClass} h-8 shrink-0 px-2.5 text-xs`, mobile.actionButton)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Adicionar linha
        </button>
      </div>

      <div className="mt-3 space-y-2">
        {items.map((item, idx) => (
          <div
            key={idx}
            className={cn('flex flex-col gap-2 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-2 sm:flex-row sm:items-center', mobile.rowEnter)}
            style={{ animationDelay: `${Math.min(idx, 5) * 40}ms` }}
          >
            <div className="w-full sm:w-36 sm:shrink-0">
              <input
                type="text"
                placeholder="Rótulo (ex: Matriz)"
                aria-label={`Rótulo da linha ${idx + 1}`}
                value={item.label}
                onChange={(e) => updateItem(idx, 'label', e.target.value)}
                className={fieldControlClass}
              />
            </div>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                placeholder={placeholderValue}
                aria-label={`${title} — valor da linha ${idx + 1}`}
                value={item.value}
                onChange={(e) => updateItem(idx, 'value', e.target.value)}
                className={`${fieldControlClass} font-mono`}
              />
            </div>
            <button
              type="button"
              onClick={() => removeItem(idx)}
              title="Remover linha"
              aria-label="Remover linha"
              className={cn(
                'inline-flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--aurora-muted)] outline-none hover:bg-[var(--aurora-hover)] hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] dark:hover:text-rose-400',
                mobile.iconButton,
                mobile.interactive
              )}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-3 flex justify-end border-t border-[var(--aurora-line)] pt-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={cn(`${primaryButtonClass} h-8 px-3 text-xs`, mobile.actionButton, mobile.fullWidth)}
        >
          {saving ? (
            <Spinner size="sm" variant="current" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Salvar {title}
        </button>
      </div>
    </section>
  )
}

export function GeneralSettings() {
  const { data: configs, isLoading } = useAppConfigs()
  const { t } = useTranslation()
  const updateConfigsBatch = useUpdateConfigsBatch()
  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [savingInfo, setSavingInfo] = useState(false)
  const [accentIndex, setAccentIndex] = useState(0)
  const [resetToken, setResetToken] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (configs) {
      const configMap: Record<string, string> = {}
      configs.forEach((c) => {
        configMap[c.key] = c.value
      })
      setLocalConfigs(configMap)
      setLogoPreview(configMap['company_logo_base64'] || null)
    }
  }, [configs])

  const handleChange = (key: string, value: string) => {
    setLocalConfigs((prev) => ({ ...prev, [key]: value }))
  }

  const handleRestore = () => {
    const configMap: Record<string, string> = {}
    configs?.forEach((c) => {
      configMap[c.key] = c.value
    })
    setLocalConfigs(configMap)
    setLogoPreview(configMap['company_logo_base64'] || null)
    setAccentIndex(0)
    setResetToken((token) => token + 1)
    toast.info('Alterações descartadas. Valores salvos restaurados.')
  }

  const handleSaveCompanyInfo = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingInfo(true)
    const keysToSave = ['company_name', 'company_trading_name']
    try {
      await updateConfigsBatch.mutateAsync(
        keysToSave.map((key) => ({ key, value: localConfigs[key] || '', description: '' })),
      )
      toast.success(t('settingsModules.general.successUpdate') as string || 'Informações corporativas atualizadas')
    } catch {
      toast.error('Erro ao atualizar informações corporativas')
    } finally {
      setSavingInfo(false)
    }
  }

  const handleExpandableSave = async (prefix: string, items: ExpandableItem[]) => {
    // Clearing and re-writing is a single logical save sent as one batch so a
    // partial failure cannot leave stale rows while reporting success.
    const batch: Array<{ key: string; value: string; description: string }> = []

    // Clear old items up to 10
    for (let i = 0; i < 10; i++) {
      batch.push({ key: `${prefix}_${i}_value`, value: '', description: '' })
      batch.push({ key: `${prefix}_${i}_label`, value: '', description: '' })
    }

    // Save new items
    for (let i = 0; i < items.length; i++) {
      if (items[i].value.trim()) {
        batch.push({
          key: `${prefix}_${i}_value`,
          value: items[i].value,
          description: `${prefix} ${i}`,
        })
        batch.push({
          key: `${prefix}_${i}_label`,
          value: items[i].label,
          description: `${prefix} ${i} label`,
        })
      }
    }

    try {
      await updateConfigsBatch.mutateAsync(batch)
    } catch {
      throw new Error(`Falha ao salvar ${prefix}`)
    }
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Imagem muito grande. Máximo 2MB.')
      return
    }

    const previousLogo = logoPreview
    const reader = new FileReader()
    reader.onerror = () => {
      toast.error('Não foi possível ler o arquivo de logotipo.')
    }
    reader.onload = async () => {
      const base64 = reader.result as string
      // Show the new logo only after the server confirms it. On failure the
      // previous logo stays visible instead of a preview of an unsaved file.
      setLogoPreview(base64)
      try {
        await updateConfigsBatch.mutateAsync([
          {
            key: 'company_logo_base64',
            value: base64,
            description: 'Logo da Empresa',
          },
        ])
        toast.success('Logotipo atualizado e confirmado pelo servidor')
      } catch {
        setLogoPreview(previousLogo)
        toast.error('Não foi possível salvar o logotipo')
      }
    }
    reader.readAsDataURL(file)
  }

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-xs text-[var(--aurora-muted)]">
        <Spinner size="md" variant="muted" />
        <span>Carregando dados da empresa...</span>
      </div>
    )
  }

  const accent = BRAND_PALETTES[accentIndex] ?? BRAND_PALETTES[0]
  const previewName =
    (localConfigs['company_trading_name'] || '').trim() ||
    (localConfigs['company_name'] || '').trim() ||
    'Sua empresa'
  const previewInitial = Array.from(previewName)[0]?.toLocaleUpperCase('pt-BR') || 'E'
  const cardStyle = {
    '--brand-ink': accent.ink,
    '--brand-mid': accent.mid,
    '--brand-light': accent.light,
    background:
      'linear-gradient(161deg, var(--brand-ink) 10%, var(--brand-mid) 73%, var(--brand-light))',
  } as CSSProperties

  return (
    <div className={cn('font-sans text-[13px] text-[var(--aurora-ink)]', mobile.root)}>
      <div className="grid grid-cols-1 gap-7 pb-2 pt-1 md:grid-cols-2 lg:gap-10">
        {/* ── Coluna esquerda: Empresa e identidade ── */}
        <section className={cn('min-w-0', mobile.sectionEnter)}>
          <div className="mb-[18px] flex min-h-[30px] items-center gap-3">
            <h2 className={sectionTitleClass}>Empresa e identidade</h2>
          </div>

          <form onSubmit={handleSaveCompanyInfo}>
            <div className="grid gap-1.5">
              <label htmlFor="company_trading_name" className={fieldLabelClass}>
                {t('settingsModules.general.tradingName') || 'Nome fantasia'}
              </label>
              <input
                id="company_trading_name"
                type="text"
                maxLength={42}
                autoComplete="off"
                placeholder="Nome da empresa"
                value={localConfigs['company_trading_name'] || ''}
                onChange={(e) => handleChange('company_trading_name', e.target.value)}
                className={fieldControlClass}
              />
            </div>

            <div className="mt-3.5 grid gap-1.5">
              <label htmlFor="company_name" className={fieldLabelClass}>
                {t('settingsModules.general.companyName') || 'Razão social'}
              </label>
              <input
                id="company_name"
                type="text"
                maxLength={42}
                autoComplete="off"
                placeholder="Não informada"
                value={localConfigs['company_name'] || ''}
                onChange={(e) => handleChange('company_name', e.target.value)}
                className={fieldControlClass}
              />
            </div>

            {/* Logotipo oficial */}
            <div className="mt-4 flex flex-col gap-4 border-b border-[var(--aurora-line)] pb-4 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group grid h-20 w-32 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-1.5 text-[var(--aurora-muted)] outline-none transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--aurora-purple)] hover:bg-[var(--aurora-hover)] active:scale-[0.97] active:duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]"
                title="Clique para enviar ou trocar logotipo"
                aria-label="Enviar ou trocar logotipo"
              >
                {logoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreview}
                    alt="Logo da Empresa"
                    className={cn('h-full w-full object-contain', mobile.fadeIn)}
                  />
                ) : (
                  <span className="flex flex-col items-center gap-1 transition-colors group-hover:text-[var(--aurora-ink)]">
                    <ImageIcon className="h-6 w-6" aria-hidden="true" />
                    <span className="text-[10px] font-medium">Logotipo</span>
                  </span>
                )}
              </button>

              <div className="min-w-0 space-y-1">
                <p className="text-[13px] font-semibold text-[var(--aurora-ink)]">
                  {t('settingsModules.general.companyLogo') || 'Logotipo Oficial'}
                </p>
                <p className="text-[11.5px] leading-relaxed text-[var(--aurora-muted)]">
                  {t('settingsModules.general.logoHelp') ||
                    'Formato PNG transparente ou JPG de alta resolução. Máx. 2MB.'}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(`${plainButtonClass} h-8 px-2.5 text-xs`, mobile.actionButton)}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {logoPreview ? 'Trocar logotipo' : 'Enviar logotipo'}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    className="hidden"
                    onChange={handleLogoUpload}
                  />
                </div>
              </div>
            </div>

            <div className={cn('mt-4 flex flex-wrap items-center gap-2', mobile.formActions)}>
              <button
                type="button"
                onClick={handleRestore}
                className={plainButtonClass}
              >
                Restaurar
              </button>
              <span className="flex-1" />
              <button type="submit" disabled={savingInfo} className={primaryButtonClass}>
                {savingInfo ? (
                  <Spinner size="sm" variant="current" />
                ) : (
                  <>
                    Salvar alterações
                    <ArrowRight className="h-[15px] w-[15px]" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="mt-5 grid gap-3">
            <ExpandableField
              title="CNPJ"
              subtitle="Unidades, matriz e filiais utilizadas para conciliação fiscal e compras."
              icon={FileText}
              configPrefix="cnpj"
              configs={localConfigs}
              onSave={(items) => handleExpandableSave('cnpj', items)}
              placeholderValue="00.000.000/0001-00"
              resetToken={resetToken}
            />

            <ExpandableField
              title="E-mail de contato"
              subtitle="Endereços para notificações automáticas de faturamento e alertas do sistema."
              icon={Mail}
              configPrefix="email_contato"
              configs={localConfigs}
              onSave={(items) => handleExpandableSave('email_contato', items)}
              placeholderValue="contato@empresa.com"
              resetToken={resetToken}
            />
          </div>
        </section>

        {/* ── Coluna direita: Prévia da identidade ── */}
        <section className={cn('min-w-0', mobile.sectionEnter)} style={{ animationDelay: '90ms' }}>
          <div className="mb-[18px] flex min-h-[30px] items-center gap-3">
            <h2 className={sectionTitleClass}>Prévia da identidade</h2>
          </div>

          <div
            className={cn(
              'relative isolate flex aspect-[480/260] max-h-[310px] min-h-[216px] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-[0_9px_17px_-12px_#392b4c55] sm:p-6',
              mobile.brandCard
            )}
            style={cardStyle}
          >
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              viewBox="0 0 480 260"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <circle cx="375" cy="149" r="61" fill="var(--brand-light)" />
              <path
                d="M0 222L109 177L186 189L241 146L284 166L341 132L384 166L461 101L480 114V260H0Z"
                fill="var(--brand-mid)"
              />
              <path
                d="M0 205L69 190L149 217L246 183L302 201L371 169L417 175L480 139V260H0Z"
                fill="var(--brand-ink)"
                opacity=".6"
              />
              <path
                d="M0 201L58 187L151 221L216 218L347 236L415 216L480 196V260H0Z"
                fill="var(--brand-ink)"
              />
              <path
                d="M257 89q6-1 12 5 6-7 12-6m-39 22q4 0 8 4 3-6 9-6m146-43q7-1 12 5 6-9 14-8"
                fill="none"
                stroke="#fff6d7"
                opacity=".7"
                strokeWidth="2"
              />
              {Array.from({ length: 24 }, (_, i) => (
                <path
                  key={i}
                  d={`M${330 + ((i * 29) % 90)} ${186 + ((i % 7) * 5)}h${6 + ((i % 6) * 3)}`}
                  stroke="var(--brand-light)"
                  opacity=".65"
                  strokeWidth="1.7"
                />
              ))}
            </svg>

            <div className="relative z-10 flex min-w-0 items-center gap-2.5 overflow-hidden pr-2 text-[13px] font-normal text-white">
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-white/40 bg-white/[0.13] text-[25px] italic leading-none text-white"
                style={{ fontFamily: 'var(--aurora-serif)' }}
                aria-hidden="true"
              >
                {previewInitial}
              </span>
              <span className="truncate">Espaço de trabalho</span>
            </div>

            <div className="relative z-10 flex min-w-0 items-center gap-3">
              <strong
                className="min-w-0 truncate text-[clamp(29px,3.4vw,52px)] font-normal leading-[1.23] tracking-[-0.045em] text-white [text-shadow:0_2px_4px_#29193426]"
                style={{ fontFamily: 'var(--aurora-serif)' }}
              >
                {previewName}
              </strong>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-3 text-[12px] text-white">
              <span className="truncate">Pareto · Aurora</span>
              <Building2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {BRAND_PALETTES.map((palette, index) => {
              const active = index === accentIndex
              return (
                <button
                  key={palette.label}
                  type="button"
                  onClick={() => setAccentIndex(index)}
                  aria-pressed={active}
                  title={`Paleta ${palette.label}`}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1.5 text-[12px] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]',
                    active
                      ? 'border-[var(--aurora-purple)] bg-[var(--aurora-tint)] text-[var(--aurora-deep)]'
                      : 'border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)]',
                    mobile.paletteButton,
                    mobile.interactive
                  )}
                >
                  <span
                    className="h-[18px] w-[18px] shrink-0 rounded-full ring-1 ring-black/10 ring-inset"
                    style={{
                      background: `linear-gradient(135deg, ${palette.ink}, ${palette.mid})`,
                    }}
                    aria-hidden="true"
                  />
                  <span>{palette.label}</span>
                  {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                </button>
              )
            })}
          </div>

          <div className="mt-5 empty:hidden">
            <DesktopUpdateCard />
          </div>
        </section>
      </div>

      <p className={cn('mt-4 flex items-start gap-2 border-t border-[var(--aurora-line)] pt-4 text-[12.5px] leading-relaxed text-[var(--aurora-muted)]', mobile.fadeIn)} style={{ animationDelay: '160ms' }}>
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>
          O nome fantasia aparece na barra lateral e nas fichas da equipe. As alterações são
          confirmadas pelo servidor antes de valerem para a empresa ativa.
        </span>
      </p>
    </div>
  )
}
