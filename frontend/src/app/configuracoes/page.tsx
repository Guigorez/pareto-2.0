'use client'

import { useState, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import {
  User,
  Building2,
  DollarSign,
  Ship,
  Layers,
  Database,
  ChevronRight,
  Search,
  Activity,
  Sliders,
  Users,
  Compass,
} from 'lucide-react'
import { useTranslation } from '@/hooks/use-translation'
import { PageShell } from '@/components/layout/page'
import { Input } from '@/components/ui/input'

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
  desc: string
  keywords: string[]
}

interface SettingSection {
  title: string
  items: SettingItem[]
}

const SETTINGS_SECTIONS: SettingSection[] = [
  {
    title: 'PERSONAL SETTINGS',
    items: [
      {
        id: 'perfil',
        label: 'Meu Perfil',
        icon: User,
        desc: 'Dados pessoais, avatar e segurança da conta',
        keywords: ['perfil', 'foto', 'avatar', 'senha', 'email', 'idioma', 'moeda', 'fuso'],
      },
    ],
  },
  {
    title: 'COMPANY SETTINGS',
    items: [
      {
        id: 'organizacao-acessos',
        label: 'Pessoas & Equipes',
        icon: Users,
        desc: 'Usuários, times, funções e responsabilidades',
        keywords: ['usuarios', 'equipes', 'times', 'membros', 'acessos', 'permissoes', 'cargos', 'cobertura'],
      },
      {
        id: 'geral',
        label: 'Empresa & Identidade',
        icon: Building2,
        desc: 'Razão social, logotipo corporativo e CNPJs',
        keywords: ['empresa', 'logo', 'logotipo', 'cnpj', 'contato', 'razao social'],
      },
      {
        id: 'financeiro',
        label: 'Taxas & Marketplaces',
        icon: DollarSign,
        desc: 'Comissões, regras de canais e WhatsApp',
        keywords: ['taxas', 'comissao', 'marketplaces', 'shopee', 'mercado livre', 'whatsapp', 'frete', 'imposto'],
      },
      {
        id: 'importacao',
        label: 'Importação & CBM',
        icon: Ship,
        desc: 'Capacidade de contêineres e alíquotas fiscais',
        keywords: ['importacao', 'cbm', 'conteiner', 'difal', 'icms', 'pis', 'cofins', 'frete interno'],
      },
      {
        id: 'modulos',
        label: 'Módulos do ERP',
        icon: Layers,
        desc: 'Parâmetros operacionais e metas ativas',
        keywords: ['modulos', 'markup', 'leadtime', 'estoque seguranca', 'recursos'],
      },
    ],
  },
  {
    title: 'SYSTEM SETTINGS',
    items: [
      {
        id: 'modelos-de-dados',
        label: 'Conexões & Metadados',
        icon: Database,
        desc: 'Banco de dados ERP e explorador de tabelas',
        keywords: ['banco', 'erp', 'sql', 'conexao', 'metadados', 'tabelas'],
      },
      {
        id: 'auditoria',
        label: 'Auditoria & Atividades',
        icon: Activity,
        desc: 'Rastreabilidade de ações, alterações e logs',
        keywords: ['auditoria', 'logs', 'historico', 'atividades', 'eventos', 'seguranca'],
      },
    ],
  },
]

export default function SettingsPage() {
  const { t } = useTranslation()
  const searchParams = useSearchParams()
  const activeTab = searchParams.get('tab') || 'perfil'
  const [searchQuery, setSearchQuery] = useState('')

  // Filtragem de seções por busca rápida
  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return SETTINGS_SECTIONS
    const query = searchQuery.toLowerCase().trim()

    return SETTINGS_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        return (
          item.label.toLowerCase().includes(query) ||
          item.desc.toLowerCase().includes(query) ||
          item.keywords.some((kw) => kw.toLowerCase().includes(query))
        )
      }),
    })).filter((section) => section.items.length > 0)
  }, [searchQuery])

  const allItems = useMemo(() => SETTINGS_SECTIONS.flatMap((s) => s.items), [])
  const activeItem = allItems.find((i) => i.id === activeTab) || allItems[0]

  const renderContent = () => {
    switch (activeTab) {
      case 'perfil':
        return <ProfileSettings />
      case 'geral':
        return <GeneralSettings />
      case 'financeiro':
        return <ConfigSettings />
      case 'importacao':
        return <ImportacaoSettings />
      case 'modelos-de-dados':
        return <DataModelsSettings />
      case 'modulos':
        return <ModuleSettings />
      case 'organizacao-acessos':
        return <OrganizationAccessSettings />
      case 'auditoria':
        return <AuditSettings />
      default:
        return <ProfileSettings />
    }
  }

  return (
    <PageShell className="space-y-4 sm:space-y-5">
      {/* ── Top Bar no Padrão Close CRM / Linear ── */}
      <div className="flex flex-col gap-2 pb-2 border-b border-border/60 sm:flex-row sm:items-center sm:justify-between">
        {/* Breadcrumbs elegantes */}
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <div className="flex items-center gap-1.5 hover:text-foreground transition-colors">
            <Sliders className="w-3.5 h-3.5" />
            <span>Configurações</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
          <span className="text-foreground font-semibold flex items-center gap-1.5">
            <activeItem.icon className="w-3.5 h-3.5 text-foreground" />
            {activeItem.label}
          </span>
        </div>

        {/* Indicador de Status do Workspace */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-muted/40 text-muted-foreground border border-border">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Workspace Ativo · Pareto 2.0
          </span>
        </div>
      </div>

      {/* ── Navegação Mobile Horizontal (Scroll suave) ── */}
      <div className="lg:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-1 no-scrollbar border-b border-border/40">
          {allItems.map((item) => {
            const isActive = activeTab === item.id
            const Icon = item.icon
            return (
              <Link
                key={item.id}
                href={`/configuracoes?tab=${item.id}`}
                className={cn(
                  'flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0',
                  isActive
                    ? 'bg-card text-foreground border border-border shadow-2xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/40',
                )}
              >
                <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-foreground' : 'text-muted-foreground')} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </div>
      </div>

      {/* ── Layout em 2 Colunas: Sidebar de Configurações + Painel de Conteúdo ── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Sidebar Navigation (3 cols) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4 lg:sticky lg:top-4">
          <div className="rounded-xl border border-border bg-card/60 backdrop-blur-xs p-3 shadow-2xs space-y-4">
            {/* Campo de Busca Rápida de Configuração */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/60" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ajuste..."
                className="h-8 pl-8 text-xs bg-muted/30 border-border/70 rounded-lg placeholder:text-muted-foreground/50 focus-visible:bg-background"
              />
            </div>

            {/* Listagem de Grupos */}
            <div className="space-y-4">
              {filteredSections.map((section, idx) => (
                <div key={idx} className="space-y-1">
                  <h3 className="text-[10px] font-mono font-semibold tracking-wider text-muted-foreground/80 uppercase px-2">
                    {section.title}
                  </h3>
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const isActive = activeTab === item.id
                      const Icon = item.icon
                      return (
                        <Link
                          key={item.id}
                          href={`/configuracoes?tab=${item.id}`}
                          className={cn(
                            'flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-all group',
                            isActive
                              ? 'bg-card text-foreground font-semibold border border-border shadow-2xs'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted/40 font-medium',
                          )}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <Icon
                              className={cn(
                                'w-4 h-4 shrink-0 transition-colors',
                                isActive ? 'text-foreground' : 'text-muted-foreground/70 group-hover:text-foreground',
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>
                          {isActive && (
                            <div className="w-1.5 h-1.5 rounded-full bg-foreground shrink-0" />
                          )}
                        </Link>
                      )
                    })}
                  </div>
                </div>
              ))}

              {filteredSections.length === 0 && (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  Nenhuma configuração encontrada para &quot;{searchQuery}&quot;.
                </div>
              )}
            </div>
          </div>

          {/* Card informativo de Ajuda / Documentação */}
          <div className="p-3 rounded-xl border border-border/60 bg-muted/20 text-[11px] text-muted-foreground space-y-1">
            <p className="font-semibold text-foreground flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-muted-foreground" />
              Central de Ajustes
            </p>
            <p className="text-[11px] leading-relaxed">
              As alterações feitas nestas telas refletem diretamente nos módulos de Vendas, Compras e Financeiro.
            </p>
          </div>
        </aside>

        {/* Painel de Conteúdo Principal (9 cols) */}
        <main className="lg:col-span-9 space-y-6 min-w-0">
          <div className="animate-in fade-in duration-200">
            {renderContent()}
          </div>
        </main>
      </div>
    </PageShell>
  )
}

