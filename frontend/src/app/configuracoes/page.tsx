'use client'

import { Suspense, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  User,
  Building2,
  DollarSign,
  Ship,
  Layers,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { PageShell, PageHeader } from '@/components/layout/page'
import { StatusDot } from '@/components/ui/status-dot'
import { Badge } from '@/components/ui/badge'

import { ProfileSettings } from '@/components/modules/config/ProfileSettings'
import { GeneralSettings } from '@/components/modules/config/GeneralSettings'
import { ConfigSettings } from '@/components/modules/config/ConfigSettings'
import { ImportacaoSettings } from '@/components/modules/config/ImportacaoSettings'
import { ModuleSettings } from '@/components/modules/config/ModuleSettings'
import { OrganizationAccessSettings } from '@/components/modules/config/OrganizationAccessSettings'

interface SettingItem {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

interface SettingCategory {
  title: string
  items: SettingItem[]
}

const SETTINGS_CATEGORIES: SettingCategory[] = [
  {
    title: 'Pessoal',
    items: [
      { id: 'perfil', label: 'Meu Perfil', icon: User },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { id: 'organizacao-acessos', label: 'Pessoas & Equipes', icon: Users },
      { id: 'geral', label: 'Empresa & Identidade', icon: Building2 },
      { id: 'financeiro', label: 'Taxas & Marketplaces', icon: DollarSign },
      { id: 'importacao', label: 'Importação & CBM', icon: Ship },
      { id: 'modulos', label: 'Módulos do ERP', icon: Layers },
    ],
  },
]

function SettingsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeTab = searchParams.get('tab') || 'perfil'

  const allItems = useMemo(
    () => SETTINGS_CATEGORIES.flatMap((category) => category.items),
    []
  )

  const handleTabChange = (tabId: string) => {
    router.push(`/configuracoes?tab=${tabId}`)
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'perfil':
        return <ProfileSettings />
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
      default:
        return <ProfileSettings />
    }
  }

  return (
    <PageShell className="space-y-6">
      {/* ── Page Header no padrão visual global Pareto ── */}
      <PageHeader
        title="Configurações"
        subtitle="Gerencie suas informações pessoais, equipe, regras fiscais e dados do sistema."
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="secondary" size="sm" className="gap-1.5">
              <StatusDot variant="online" ping={false} pulse={false} size="sm" />
              Workspace Ativo · Pareto 2.0
            </Badge>
          </div>
        }
      />

      {/* ── Estrutura Lateral: Navegação à Esquerda + Conteúdo à Direita (Padrão Mockup) ── */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Sidebar Lateral de Navegação das Configurações */}
        <aside className="w-full lg:w-56 shrink-0">
          {/* Versão Desktop: Categorias verticais limpas com item ativo em pill sutil */}
          <nav className="hidden lg:block space-y-6 sticky top-6">
            {SETTINGS_CATEGORIES.map((category) => (
              <div key={category.title} className="space-y-1">
                <h3 className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-3 py-1">
                  {category.title}
                </h3>
                <div className="space-y-0.5">
                  {category.items.map((item) => {
                    const isActive = activeTab === item.id
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.id}
                        href={`/configuracoes?tab=${item.id}`}
                        onClick={() => handleTabChange(item.id)}
                        className={cn(
                          'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors',
                          isActive
                            ? 'bg-zinc-100/90 dark:bg-[#18181b] text-foreground font-semibold'
                            : 'text-muted-foreground hover:text-foreground hover:bg-zinc-100/60 dark:hover:bg-zinc-900/50 font-medium'
                        )}
                      >
                        <Icon
                          className={cn(
                            'w-4 h-4 shrink-0 transition-colors',
                            isActive ? 'text-foreground' : 'text-muted-foreground/70'
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Versão Mobile: Chips horizontais scrolláveis */}
          <div className="lg:hidden w-full overflow-x-auto no-scrollbar pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center gap-1.5 min-w-max">
              {allItems.map((item) => {
                const isActive = activeTab === item.id
                const Icon = item.icon
                return (
                  <Link
                    key={item.id}
                    href={`/configuracoes?tab=${item.id}`}
                    onClick={() => handleTabChange(item.id)}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-colors',
                      isActive
                        ? 'bg-zinc-100/90 dark:bg-[#18181b] text-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground hover:bg-zinc-100/60 dark:hover:bg-zinc-900/50 font-medium'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </aside>

        {/* Painel de Conteúdo Principal (Direita) */}
        <main className="flex-1 min-w-0 w-full">
          <div className="animate-page-enter">
            {renderContent()}
          </div>
        </main>
      </div>
    </PageShell>
  )
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-muted-foreground">Carregando configurações...</div>}>
      <SettingsContent />
    </Suspense>
  )
}

