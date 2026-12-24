'use client'

import { useState, useRef, useEffect, useMemo, type CSSProperties } from 'react'
import { Spinner } from '@/components/ui/spinner'
import {
  ArrowRight,
  Camera,
  Contact,
  Info,
  Moon,
  Sun,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { useUserContext } from '@/context/UserContext'
import { toast } from 'sonner'
import Cropper from 'react-easy-crop'
import { getCroppedImg } from '@/lib/cropImage'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import {
  describeErrorMessage,
  shouldShowProfileSaveError,
} from '@/components/modules/config/profile-security'
import mobile from './admin-mobile.module.css'

const sectionTitleClass =
  'text-[18px] font-semibold leading-tight tracking-[-0.035em] text-[var(--aurora-ink)]'

const fieldLabelClass = 'text-[12.5px] font-medium text-[var(--aurora-muted)]'

const fieldControlClass =
  'h-[38px] w-full min-w-0 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-[13px] font-normal text-[var(--aurora-ink)] outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[var(--aurora-soft)] focus:border-[var(--aurora-purple)] focus:shadow-[0_0_0_3px_var(--aurora-tint)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--aurora-hover)] disabled:text-[var(--aurora-muted)] motion-reduce:transition-none'

const plainButtonClass =
  'inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-[13px] text-[13px] font-medium text-[var(--aurora-ink)] shadow-[0_1px_2px_#211e3010] transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-deep)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none'

const primaryButtonClass =
  'group/primary inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] bg-[var(--aurora-purple)] px-3.5 text-[13px] font-medium text-[var(--aurora-canvas)] transition-[background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-[var(--aurora-deep)] hover:shadow-[0_6px_16px_-8px_#9c7cd5aa] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none'

// Paleta "Ameixa" da base do protótipo (`orgColors[0]`), usada no cartão.
const CARD_STYLE = {
  '--brand-ink': '#453661',
  '--brand-mid': '#9c7cd5',
  '--brand-light': '#ffb28e',
  background:
    'linear-gradient(161deg, var(--brand-ink) 10%, var(--brand-mid) 73%, var(--brand-light))',
} as CSSProperties

export function ProfileSettings() {
  const { currentUser, updateProfile, activeCompany } = useUserContext()
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [name, setName] = useState(currentUser?.name || '')
  const [nickname, setNickname] = useState(currentUser?.nickname || '')
  const [language, setLanguage] = useState(currentUser?.language || 'pt-BR')
  const [currency, setCurrency] = useState(currentUser?.currency || 'BRL')
  const [timezone, setTimezone] = useState(currentUser?.timezone || 'America/Sao_Paulo')
  const [saving, setSaving] = useState(false)
  const [savingPreferences, setSavingPreferences] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(currentUser?.avatar || null)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  // Data de exemplo estável para a prévia regional (mesmo horário de referência da base).
  const [sampleDate] = useState(() => {
    const now = new Date()
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 15, 0, 0))
  })

  // Image Crop States
  const [cropModalOpen, setCropModalOpen] = useState(false)
  const [imageToCrop, setImageToCrop] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null)

  // Sync state only when the persisted profile values change. Tracking the
  // primitives (instead of the object identity) avoids wiping unsaved edits
  // when unrelated context data, such as permissions, resolves.
  const profileId = currentUser?.id
  const profileName = currentUser?.name
  const profileNickname = currentUser?.nickname
  const profileAvatar = currentUser?.avatar
  const profileLanguage = currentUser?.language
  const profileCurrency = currentUser?.currency
  const profileTimezone = currentUser?.timezone

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!profileId) return
    setName(profileName || '')
    setNickname(profileNickname || '')
    setAvatarPreview(profileAvatar || null)
    setLanguage(profileLanguage || 'pt-BR')
    setCurrency(profileCurrency || 'BRL')
    setTimezone(profileTimezone || 'America/Sao_Paulo')
  }, [
    profileId,
    profileName,
    profileNickname,
    profileAvatar,
    profileLanguage,
    profileCurrency,
    profileTimezone,
  ])

  const sampleLocaleText = useMemo(() => {
    try {
      const when = sampleDate.toLocaleString(language, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone,
      })
      const amount = (1000).toLocaleString(language, {
        style: 'currency',
        currency,
      })
      return `${when}  ·  ${amount}`
    } catch {
      const when = sampleDate.toLocaleString('pt-BR', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      })
      return `${when}  ·  R$ 1.000,00`
    }
  }, [language, currency, timezone, sampleDate])

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Imagem muito grande. Máximo 5MB.')
      return
    }
    if (!file.type.startsWith('image/') || file.type === 'image/gif') {
      toast.error('Formato inválido. Use JPG ou PNG.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result as string
      setImageToCrop(base64)
      setCropModalOpen(true)
      setCrop({ x: 0, y: 0 })
      setZoom(1)
      if (avatarInputRef.current) {
        avatarInputRef.current.value = ''
      }
    }
    reader.readAsDataURL(file)
  }

  const onCropComplete = (croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels)
  }

  const saveCroppedImage = async () => {
    if (!imageToCrop || !croppedAreaPixels) return
    if (!currentUser || !updateProfile) {
      toast.error('Sessão de autenticação indisponível. Recarregue a página e tente novamente.')
      return
    }
    try {
      const croppedImageBase64 = await getCroppedImg(imageToCrop, croppedAreaPixels)
      let partialSync = false
      try {
        await updateProfile(currentUser.id, { avatar: croppedImageBase64 })
      } catch (err) {
        // A partial sync warning already explains that the provider saved the
        // photo but the internal database did not; keep the applied preview.
        if (shouldShowProfileSaveError(err)) throw err
        partialSync = true
      }
      setAvatarPreview(croppedImageBase64)
      setCropModalOpen(false)
      setImageToCrop(null)
      if (!partialSync) {
        toast.success('Foto de perfil atualizada e confirmada pelo provedor.')
      }
    } catch (e: any) {
      console.error(e)
      toast.error(e?.message || 'Erro ao processar e salvar imagem.')
    }
  }

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!currentUser) return

    const profileChanged =
      name !== currentUser.name ||
      nickname !== (currentUser.nickname || '') ||
      (avatarPreview || null) !== (currentUser.avatar || null)

    if (!profileChanged) {
      toast.info('Nenhuma alteração de perfil para salvar.')
      return
    }

    if (!updateProfile) {
      toast.error('Sessão sem provedor de perfil. Recarregue a página e tente novamente.')
      return
    }

    setSaving(true)
    try {
      await updateProfile(currentUser.id, {
        name,
        nickname,
        avatar: avatarPreview || currentUser.avatar,
      })
      toast.success('Perfil atualizado e confirmado pelo provedor de autenticação.')
    } catch (err: any) {
      console.error('Erro ao salvar perfil:', err)
      if (shouldShowProfileSaveError(err)) {
        toast.error(err?.message || 'Não foi possível confirmar o salvamento do perfil.')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleSavePreferences = async () => {
    if (!currentUser) return

    const preferencesChanged =
      language !== (currentUser.language || 'pt-BR') ||
      currency !== (currentUser.currency || 'BRL') ||
      timezone !== (currentUser.timezone || 'America/Sao_Paulo')

    if (!preferencesChanged) {
      toast.info('Nenhuma preferência regional para salvar.')
      return
    }
    if (!updateProfile) {
      toast.error('Sessão sem provedor de perfil. Recarregue a página e tente novamente.')
      return
    }

    setSavingPreferences(true)
    try {
      // Regional preferences are personal: they never carry company data.
      await updateProfile(currentUser.id, { language, currency, timezone })
      toast.success('Preferências da sua conta salvas e confirmadas pelo provedor.')
    } catch (err) {
      console.error('Erro ao salvar preferências:', err)
      if (shouldShowProfileSaveError(err)) {
        toast.error('Não foi possível confirmar o salvamento das preferências.', {
          description: describeErrorMessage(
            err,
            'O provedor de autenticação não confirmou a alteração.'
          ),
        })
      }
    } finally {
      setSavingPreferences(false)
    }
  }

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!currentUser) return

    const profileChanged =
      name !== currentUser.name ||
      nickname !== (currentUser.nickname || '') ||
      (avatarPreview || null) !== (currentUser.avatar || null)
    const preferencesChanged =
      language !== (currentUser.language || 'pt-BR') ||
      currency !== (currentUser.currency || 'BRL') ||
      timezone !== (currentUser.timezone || 'America/Sao_Paulo')

    if (!profileChanged && !preferencesChanged) {
      toast.info('Nenhuma alteração para salvar.')
      return
    }
    if (profileChanged) await handleSaveProfile()
    if (preferencesChanged) await handleSavePreferences()
  }

  const handleRestore = () => {
    if (!currentUser) return
    setName(currentUser.name || '')
    setNickname(currentUser.nickname || '')
    setLanguage(currentUser.language || 'pt-BR')
    setCurrency(currentUser.currency || 'BRL')
    setTimezone(currentUser.timezone || 'America/Sao_Paulo')
    setAvatarPreview(currentUser.avatar || null)
    toast.info('Alterações descartadas. Valores salvos restaurados.')
  }

  if (!currentUser) {
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-xs text-[var(--aurora-muted)]">
        <Spinner size="md" variant="muted" />
        <span>Carregando informações do perfil...</span>
      </div>
    )
  }

  const initials = (currentUser.name || 'Usuário')
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const companyName = activeCompany?.trading_name || activeCompany?.name || 'Espaço de trabalho'
  const companyInitial = Array.from(companyName)[0]?.toLocaleUpperCase('pt-BR') || 'P'
  const cardName = nickname.trim() || currentUser.name || 'Usuário'
  const isDark = mounted ? resolvedTheme === 'dark' : false
  const isSaving = saving || savingPreferences
  const themeButtonBase =
    'cursor-pointer rounded-md px-2.5 py-[5px] text-[12px] leading-[1.35] whitespace-nowrap outline-none transition-[background-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] motion-reduce:transition-none'
  const themeButtonIdle = 'font-medium text-[var(--aurora-muted)] hover:text-[var(--aurora-deep)]'
  const themeButtonChosen =
    'bg-[var(--aurora-canvas)] font-semibold text-[var(--aurora-ink)] shadow-[0_1px_4px_#21143519,0_0_0_1px_#2d224408]'

  return (
    <div className={cn('font-sans text-[13px] text-[var(--aurora-ink)]', mobile.root)}>
      {/* ── Dados pessoais + Meu cartão ── */}
      <div className="grid grid-cols-1 gap-7 pb-2 pt-1 md:grid-cols-2 lg:gap-10">
        <section className="min-w-0 motion-safe:animate-slide-up">
          <div className="mb-[18px] flex min-h-[30px] items-center gap-3">
            <h2 className={sectionTitleClass}>Dados pessoais</h2>
          </div>

          <form onSubmit={handleSaveAll}>
            <div className="grid gap-1.5">
              <label htmlFor="profile_name" className={fieldLabelClass}>
                Nome
              </label>
              <input
                id="profile_name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className={fieldControlClass}
              />
            </div>

            <div className="mt-3.5 grid gap-1.5">
              <label htmlFor="profile_nickname" className={fieldLabelClass}>
                Como quer aparecer no cartão?
              </label>
              <input
                id="profile_nickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                autoComplete="off"
                placeholder={currentUser.name || 'Seu nome'}
                className={fieldControlClass}
              />
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-[13px] sm:grid-cols-2">
              <div className="grid min-w-0 gap-1.5">
                <label htmlFor="profile_language" className={fieldLabelClass}>
                  Idioma
                </label>
                <div className="group relative">
                  <select
                    id="profile_language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className={`${fieldControlClass} cursor-pointer appearance-none pr-8`}
                  >
                    <option value="pt-BR">Português (Brasil)</option>
                    <option value="en-US">English (US)</option>
                    <option value="es-ES">Español</option>
                  </select>
                  <svg
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--aurora-muted)] transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:rotate-180 group-focus-within:text-[var(--aurora-purple)] motion-reduce:transition-none"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 8l4 4 4-4" />
                  </svg>
                </div>
              </div>

              <div className="grid min-w-0 gap-1.5">
                <label htmlFor="profile_currency" className={fieldLabelClass}>
                  Moeda
                </label>
                <div className="group relative">
                  <select
                    id="profile_currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={`${fieldControlClass} cursor-pointer appearance-none pr-8`}
                  >
                    <option value="BRL">Real (BRL)</option>
                    <option value="USD">Dólar (USD)</option>
                    <option value="EUR">Euro (EUR)</option>
                  </select>
                  <svg
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--aurora-muted)] transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:rotate-180 group-focus-within:text-[var(--aurora-purple)] motion-reduce:transition-none"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 8l4 4 4-4" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="mt-3.5 grid gap-1.5">
              <label htmlFor="profile_timezone" className={fieldLabelClass}>
                Fuso horário
              </label>
              <div className="group relative">
                <select
                  id="profile_timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className={`${fieldControlClass} cursor-pointer appearance-none pr-8`}
                >
                  <option value="America/Sao_Paulo">Brasília</option>
                  <option value="America/Manaus">Manaus</option>
                  <option value="America/Rio_Branco">Rio Branco</option>
                  <option value="America/Noronha">Fernando de Noronha</option>
                  <option value="America/New_York">New York (EST/EDT)</option>
                  <option value="Europe/London">London (GMT/BST)</option>
                </select>
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--aurora-muted)] transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:rotate-180 group-focus-within:text-[var(--aurora-purple)] motion-reduce:transition-none"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 8l4 4 4-4" />
                </svg>
              </div>
            </div>

            <div className={cn('mt-4 flex flex-wrap items-center gap-2', mobile.formActions)}>
              <button type="button" onClick={handleRestore} className={plainButtonClass}>
                Restaurar
              </button>
              <span className="flex-1" />
              <button type="submit" disabled={isSaving} className={primaryButtonClass}>
                {isSaving ? (
                  <Spinner size="sm" variant="current" />
                ) : (
                  <>
                    Salvar alterações
                    <ArrowRight
                      className="h-[15px] w-[15px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/primary:translate-x-0.5 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        <section className="min-w-0 motion-safe:animate-slide-up [animation-delay:70ms]">
          <div className="mb-[18px] flex min-h-[30px] items-center gap-3">
            <h2 className={sectionTitleClass}>Meu cartão</h2>
          </div>

          <div
            className={cn(
              'group/card relative isolate flex aspect-[480/260] max-h-[310px] min-h-[216px] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-[0_9px_17px_-12px_#392b4c55] transition-[translate,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-18px_#392b4c88] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
              mobile.brandCard
            )}
            style={CARD_STYLE}
          >
            <svg
              className="pointer-events-none absolute inset-0 z-0 h-full w-full origin-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/card:scale-[1.025] motion-reduce:transition-none"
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

            <div className="relative z-10 flex min-w-0 items-center gap-2.5 overflow-hidden whitespace-nowrap pr-2 text-[13px] font-normal text-white">
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-white/40 bg-white/[0.13] text-[25px] italic leading-none text-white"
                style={{ fontFamily: 'var(--aurora-serif)' }}
                aria-hidden="true"
              >
                {companyInitial}
              </span>
              <span className="truncate">{companyName}</span>
            </div>

            <div className="relative z-10 flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Alterar foto de perfil"
                title="Alterar foto de perfil"
                className="group relative h-[52px] w-[52px] shrink-0 cursor-pointer overflow-hidden rounded-full bg-white/25 shadow-[0_0_0_3px_#fff] outline-none transition-[box-shadow,scale] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] hover:shadow-[0_0_0_3px_#fff,0_8px_18px_-8px_#2b163b88] focus-visible:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95 motion-reduce:transition-none"
              >
                {avatarPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarPreview}
                    alt="Foto de perfil"
                    className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center text-[15px] font-semibold text-white">
                    {initials}
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
              <strong
                className="min-w-0 truncate text-[clamp(24px,2.6vw,38px)] font-normal leading-[1.23] tracking-[-0.045em] text-white [text-shadow:0_2px_4px_#29193426]"
                style={{ fontFamily: 'var(--aurora-serif)' }}
              >
                {cardName}
              </strong>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-3 text-[12px] text-white">
              <span className="truncate">{currentUser.name}</span>
              <Contact className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            </div>
          </div>

          <p
            className="mb-3 mt-[18px] text-center text-[13px] tabular-nums text-[var(--aurora-muted)]"
            aria-live="polite"
          >
            <span key={sampleLocaleText} className="inline-block motion-safe:animate-enter-smooth">
              {sampleLocaleText}
            </span>
          </p>

          <div className={cn('flex flex-wrap items-center justify-center gap-2 motion-safe:animate-enter-smooth [animation-delay:120ms]', mobile.photoRow)}>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className={`group ${plainButtonClass} h-8 px-2.5 text-xs`}
            >
              <Camera className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none" aria-hidden="true" />
              Alterar foto
            </button>
            <span className="text-[11px] text-[var(--aurora-soft)]">
              JPG ou PNG · até 5 MB · 400x400px recomendado
            </span>
          </div>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png"
            className="hidden"
            onChange={handleAvatarUpload}
          />
        </section>
      </div>

      {/* ── Aparência do Aurora ── */}
      <div className={cn('mt-8 flex flex-wrap items-center gap-3 border-y border-[var(--aurora-line)] py-5 motion-safe:animate-enter-smooth [animation-delay:160ms]', mobile.themeRow)}>
        {isDark ? (
          <Moon className="h-[21px] w-[21px] shrink-0 text-[var(--aurora-deep)] motion-safe:animate-pop-in" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Sun className="h-[21px] w-[21px] shrink-0 text-[var(--aurora-deep)] motion-safe:animate-pop-in" strokeWidth={1.75} aria-hidden="true" />
        )}
        <div className="grid min-w-0 gap-0.5 text-left">
          <b className="text-[14px] font-semibold text-[var(--aurora-ink)]">Aparência do Aurora</b>
          <small className="text-[12px] font-normal text-[var(--aurora-muted)]">
            Tema da janela inteira
          </small>
        </div>
        <span className="flex-1" />
        <div
          role="group"
          aria-label="Tema da janela inteira"
          className="flex flex-none gap-px rounded-[9px] bg-[var(--aurora-neutral)] p-[3px]"
        >
          <button
            type="button"
            onClick={() => setTheme('light')}
            aria-pressed={!isDark}
            className={`${themeButtonBase} ${!isDark ? themeButtonChosen : themeButtonIdle}`}
          >
            Dia
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            aria-pressed={isDark}
            className={`${themeButtonBase} ${isDark ? themeButtonChosen : themeButtonIdle}`}
          >
            Noite
          </button>
        </div>
      </div>

      <p className="mt-4 flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--aurora-muted)] motion-safe:animate-enter-smooth [animation-delay:220ms]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>
          Idioma, moeda e fuso alteram o exemplo sob o cartão. A prévia não realiza conversão
          cambial.
        </span>
      </p>

      {/* ── Modal de Recorte de Avatar ── */}
      <Dialog open={cropModalOpen} onOpenChange={setCropModalOpen}>
        <DialogContent className={cn('sm:max-w-md rounded-2xl border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5 text-[var(--aurora-ink)]', mobile.dialogContent)}>
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold tracking-tight text-[var(--aurora-ink)]">
              Ajustar foto de perfil
            </DialogTitle>
          </DialogHeader>
          <div className="relative mt-2 h-64 w-full overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-neutral)] motion-safe:animate-enter-smooth">
            {imageToCrop && (
              <Cropper
                image={imageToCrop}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
              />
            )}
          </div>
          <div className="space-y-1.5 px-1 pt-3 motion-safe:animate-enter-smooth [animation-delay:80ms]">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--aurora-muted)]">
              <span>Zoom</span>
              <span className="font-mono tabular-nums">{zoom.toFixed(1)}x</span>
            </div>
            <Slider
              value={[zoom]}
              min={1}
              max={3}
              step={0.1}
              onValueChange={(value) => setZoom(value[0])}
            />
          </div>
          <DialogFooter className="gap-2 pt-3">
            <button
              type="button"
              onClick={() => setCropModalOpen(false)}
              className={plainButtonClass}
            >
              Cancelar
            </button>
            <button type="button" onClick={saveCroppedImage} className={primaryButtonClass}>
              Salvar foto
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
