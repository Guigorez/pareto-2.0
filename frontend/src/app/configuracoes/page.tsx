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
  Database,
  Activity,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { PageShell, PageHeader } from '@/components/layout/page'
import { StatusDot } from '@/components/ui/status-dot'

import { ProfileSettings } from '@/components/modules/config/ProfileSettings'
import { GeneralSettings } from '@/components/modules/config/GeneralSettings'
import { ConfigSettings } from '@/components/modules/config/ConfigSettings'
import { ImportacaoSettings } from '@/components/modules/config/ImportacaoSettings'
import { ModuleSettings } from '@/components/modules/config/ModuleSettings'
import { DataModelsSettings } from '@/components/modules/config/DataModelsSettings'
import { OrganizationAccessSettings } from '@/components/modules/config/OrganizationAccessSettings'
import { AuditSettings } from '@/components/modules/config/AuditSettings'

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
  {
    title: 'Sistema',
    items: [
      { id: 'modelos-de-dados', label: 'Conexões & Metadados', icon: Database },
      { id: 'auditoria', label: 'Auditoria & Atividades', icon: Activity },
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
      case 'modelos-de-dados':
        return <DataModelsSettings />
      case 'auditoria':
        return <AuditSettings />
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
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-muted/40 text-muted-foreground border border-border">
              <StatusDot variant="online" ping size="sm" />
              Workspace Ativo · Pareto 2.0
            </span>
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
                <h3 className="text-[10px] font-semibold tracking-wider text-muted-foreground/80 uppercase px-3 py-1">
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
                            ? 'bg-muted text-foreground font-semibold shadow-2xs'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted/40 font-medium'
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
          <div className="lg:hidden w-full overflow-x-auto no-scrollbar pb-2 border-b border-border">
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
                        ? 'bg-muted text-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/40 font-medium'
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

