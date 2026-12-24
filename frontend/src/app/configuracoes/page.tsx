'use client'

import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  User,
  CircleUserRound,
  Building2,
  DollarSign,
  Ship,
  Layers,
  Map,
  Users,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { PERMISSIONS } from '@/config/permissions'
import { useRBAC } from '@/hooks/useRBAC'
import { useUserContext } from '@/context/UserContext'

import { GeneralSettings } from '@/components/modules/config/GeneralSettings'
import { ConfigSettings } from '@/components/modules/config/ConfigSettings'
import { ImportacaoSettings } from '@/components/modules/config/ImportacaoSettings'
import { ModuleSettings } from '@/components/modules/config/ModuleSettings'
import { resolveWorkspaceLabel } from '@/components/modules/config/settings-status'

const ProfileSettings = dynamic(
  () => import('@/components/modules/config/ProfileSettings').then((mod) => mod.ProfileSettings),
  { ssr: false },
)
const OrganizationAccessSettings = dynamic(
  () =>
    import('@/components/modules/config/OrganizationAccessSettings').then(
      (mod) => mod.OrganizationAccessSettings,
    ),
  { ssr: false },
)
import {
  findSettingsTab,
  normaliseSettingsTabId,
  visibleSettingsCategories,
  visibleSettingsTabBarItems,
} from './settings-tabs'
import styles from './admin-aurora.module.css'

const TAB_ICONS: Record<string, LucideIcon> = {
  perfil: User,
  'organizacao-acessos': Users,
  geral: Building2,
  financeiro: DollarSign,
  importacao: Ship,
  modulos: Layers,
}

const PEOPLE_TAB_IDS = ['organizacao-acessos']

function renderSettingsTab(tabId: string) {
  switch (tabId) {
    case 'organizacao-acessos':
      return <OrganizationAccessSettings />
    case 'geral':
      return <GeneralSettings />
    case 'financeiro':
      return <ConfigSettings />
    case 'importacao':
      return <ImportacaoSettings />
    case 'modulos':
      return <ModuleSettings />
    case 'perfil':
    default:
      return <ProfileSettings />
  }
}

function CompanySettingsGate({ pending }: { pending: boolean }) {
  return (
    <div
      className={cn(
        'flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-8 text-center',
        styles.gateCard
      )}
    >
      {pending ? (
        <>
          <Spinner size="lg" variant="muted" />
          <p className="text-xs text-[var(--aurora-muted)]">
            Verificando suas permissões de empresa...
          </p>
        </>
      ) : (
        <>
          <ShieldAlert className="h-7 w-7 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--aurora-ink)]">
            Acesso restrito ou indisponível
          </p>
          <p className="max-w-md text-xs leading-relaxed text-[var(--aurora-muted)]">
            As configurações da empresa exigem permissão de administração verificada pelo
            servidor, que também valida cada salvamento. Se você já é administrador, confirme a
            conexão com a API e recarregue a página.
          </p>
          <Button asChild variant="outline" size="sm" className={cn('mt-1 h-8 text-xs', styles.gateAction)}>
            <Link href="/configuracoes?tab=perfil">Voltar ao meu perfil</Link>
          </Button>
        </>
      )}
    </div>
  )
}

function PlanTabIndicator({
  tabsRef,
  activeTabId,
}: {
  tabsRef: RefObject<HTMLDivElement | null>
  activeTabId: string
}) {
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null)
  const [ready, setReady] = useState(false)
  const firstMeasureRef = useRef(true)

  useEffect(() => {
    const tabsElement = tabsRef.current
    const activeElement = tabsElement?.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]'
    )
    if (!tabsElement || !activeElement) return

    let frame = 0
    const measure = () => {
      const left = activeElement.offsetLeft
      const width = activeElement.offsetWidth
      setIndicator((previous) =>
        previous && previous.left === left && previous.width === width
          ? previous
          : { left, width }
      )
    }

    frame = window.requestAnimationFrame(() => {
      measure()
      if (firstMeasureRef.current) {
        frame = window.requestAnimationFrame(() => {
          firstMeasureRef.current = false
          setReady(true)
        })
      }
    })

    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(tabsElement)
      observer.observe(activeElement)
    }

    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [activeTabId, tabsRef])

  return (
    <span
      aria-hidden="true"
      className={styles.planTabIndicator}
      data-ready={ready ? 'true' : 'false'}
      style={{
        transform: `translate3d(${indicator?.left ?? 0}px, 0, 0)`,
        width: `${indicator?.width ?? 0}px`,
      }}
    />
  )
}

function SettingsContent() {
  const searchParams = useSearchParams()
  const { hasPermission, isLoading: isRbacLoading, isReady } = useRBAC()
  const {
    activeCompany,
    activeCompanySlug,
    isLoading: isUserLoading,
  } = useUserContext()

  const canManageCompanySettings = hasPermission(PERMISSIONS.PAGE_SYSTEM_SETTINGS)
  const accessPending =
    !canManageCompanySettings && !isReady && (isRbacLoading || isUserLoading)

  const categories = useMemo(
    () => visibleSettingsCategories(canManageCompanySettings),
    [canManageCompanySettings]
  )
  const allItems = useMemo(
    () => categories.flatMap((category) => category.items),
    [categories]
  )
  const tabBarItems = useMemo(
    () => visibleSettingsTabBarItems(canManageCompanySettings),
    [canManageCompanySettings]
  )

  const rawTab = searchParams.get('tab')
  const activeTabId = normaliseSettingsTabId(rawTab)
  const isPerfilTab = activeTabId === 'perfil'
  const activeDefinition = findSettingsTab(activeTabId)
  const workspaceLabel = resolveWorkspaceLabel(activeCompany, activeCompanySlug)
  const isRestricted =
    activeDefinition?.scope === 'company' && !canManageCompanySettings

  const isPeopleTab =
    PEOPLE_TAB_IDS.includes(activeTabId) ||
    Boolean(activeDefinition && PEOPLE_TAB_IDS.includes(activeDefinition.id))
  const heroTitle = isPerfilTab
    ? 'Meu perfil'
    : isPeopleTab
      ? 'Pessoas e equipes'
      : 'Configurações'

  const perfilTab = allItems.find((item) => item.id === 'perfil')
  const geralTab = allItems.find((item) => item.id === 'geral')
  const peopleTab = allItems.find((item) => PEOPLE_TAB_IDS.includes(item.id))
  const activePeopleTab = PEOPLE_TAB_IDS.includes(activeTabId)

  const tabsRef = useRef<HTMLDivElement | null>(null)
  const tabBarVisible = !isPerfilTab && !isPeopleTab && tabBarItems.length > 0

  type BannerTool = {
    key: string
    href: string
    label: string
    icon: LucideIcon
  }
  const bannerTools: BannerTool[] = []

  if (isPerfilTab) {
    bannerTools.push(
      {
        key: 'minha-mesa',
        href: '/configuracoes?tab=organizacao-acessos',
        label: 'Minha mesa',
        icon: Map,
      },
      {
        key: 'empresa',
        href: '/configuracoes?tab=geral',
        label: 'Empresa',
        icon: Building2,
      }
    )
  } else if (activePeopleTab) {
    if (geralTab) {
      bannerTools.push({
        key: 'empresa',
        href: `/configuracoes?tab=${geralTab.id}`,
        label: 'Empresa',
        icon: Building2,
      })
    }
    if (perfilTab) {
      bannerTools.push({
        key: 'perfil',
        href: '/configuracoes?tab=perfil',
        label: 'Meu perfil',
        icon: CircleUserRound,
      })
    }
  } else {
    if (peopleTab) {
      bannerTools.push({
        key: 'pessoas',
        href: `/configuracoes?tab=${peopleTab.id}`,
        label: 'Pessoas e acessos',
        icon: Users,
      })
    }
    if (perfilTab) {
      bannerTools.push({
        key: 'perfil',
        href: '/configuracoes?tab=perfil',
        label: 'Meu perfil',
        icon: CircleUserRound,
      })
    }
  }

  return (
    <div className={styles.page} data-aurora-full-bleed="true">
      {/* ── Banner editorial Pareto Aurora ── */}
      <header className={styles.coast}>
        <div className={styles.coastVista} aria-hidden="true">
          <div style={{ backgroundImage: 'url(/aurora/paisagens/entrada-claro.svg)' }} />
          <div style={{ backgroundImage: 'url(/aurora/paisagens/entrada-escuro.svg)' }} />
        </div>
        <div className={styles.coastScrim} aria-hidden="true" />

        <div className={styles.coastCopy}>
          <div className={styles.coastTitle}>
            <h1>{heroTitle}</h1>
            <span className={styles.coastDivider} aria-hidden="true" />
            {geralTab ? (
              <Link
                href={`/configuracoes?tab=${geralTab.id}`}
                className={styles.teamButton}
                title="Empresa e identidade"
              >
                <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{workspaceLabel}</span>
              </Link>
            ) : (
              <span className={styles.teamLabel}>
                <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{workspaceLabel}</span>
              </span>
            )}
          </div>

          {bannerTools.length > 0 && (
            <div className={styles.coastTools}>
              {bannerTools.map((tool) => {
                const Icon = tool.icon
                return (
                  <Link key={tool.key} href={tool.href} className={styles.coastButton}>
                    <Icon className="size-[15px] shrink-0" aria-hidden="true" />
                    <span>{tool.label}</span>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </header>

      <div className={styles.body}>
        {/* ── Abas editoriais com indicador inferior (Meu perfil e Pessoas e acessos são páginas isoladas) ── */}
        {tabBarVisible && (
          <div
            ref={tabsRef}
            className={styles.planTabs}
            role="tablist"
            aria-label="Seções de configurações"
          >
            {tabBarItems.map((item) => {
              const isActive = activeTabId === item.id
              const Icon = TAB_ICONS[item.id] ?? User
              return (
                <Link
                  key={item.id}
                  href={`/configuracoes?tab=${item.id}`}
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(styles.planTab, isActive && styles.planTabActive)}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
            <PlanTabIndicator tabsRef={tabsRef} activeTabId={activeTabId} />
          </div>
        )}

        <main className={cn(styles.content, 'min-w-0')}>
          <div
            key={`${activeTabId}:${
              isRestricted ? (accessPending ? 'pending' : 'restricted') : 'panel'
            }`}
            className={styles.tabPanel}
          >
            {!isPerfilTab && !isRestricted && activeDefinition && (
              <p className={styles.scopeLine}>
                {activeDefinition.scope === 'person' ? (
                  <>
                    <User className="shrink-0" aria-hidden="true" />
                    Aplicado apenas à sua conta.
                  </>
                ) : (
                  <>
                    <Building2 className="shrink-0" aria-hidden="true" />
                    Aplicado a toda a empresa {workspaceLabel}.
                  </>
                )}
              </p>
            )}
            {isRestricted ? (
              <CompanySettingsGate pending={accessPending} />
            ) : (
              renderSettingsTab(activeTabId)
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.page} data-aurora-full-bleed="true">
          <div className={styles.fallback}>Carregando configurações...</div>
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  )
}
