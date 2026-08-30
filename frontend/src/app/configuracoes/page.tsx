'use client'

import { ConfigSettings } from '@/components/modules/config/ConfigSettings'
import { GeneralSettings } from '@/components/modules/config/GeneralSettings'
import { DataModelsSettings } from '@/components/modules/config/DataModelsSettings'
import { ModuleSettings } from '@/components/modules/config/ModuleSettings'
import { ProfileSettings } from '@/components/modules/config/ProfileSettings'
import { OrganizationAccessSettings } from '@/components/modules/config/OrganizationAccessSettings'
import { AuditSettings } from '@/components/modules/config/AuditSettings'
import { ImportacaoSettings } from '@/components/modules/config/ImportacaoSettings'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { 
  Settings, 
  User, 
  Building2, 
  DollarSign, 
  Ship, 
  Layers, 
  Database, 
  ShieldCheck,
  ChevronRight,
  Sparkles,
  Sliders
} from 'lucide-react'
import { useTranslation } from '@/hooks/use-translation'

export default function SettingsPage() {
  const { t } = useTranslation()
  const searchParams = useSearchParams()
  const activeTab = searchParams.get('tab') || 'perfil'

  const SETTINGS_SECTIONS = [
    {
      title: "Pessoal",
      items: [
        { id: 'perfil', label: "Meu Perfil", icon: User, desc: "Dados pessoais, avatar e segurança" }
      ]
    },
    {
      title: "Organização",
      items: [
        { id: 'geral', label: "Empresa & Geral", icon: Building2, desc: "Razão social, CNPJ e logos" },
        { id: 'financeiro', label: "Financeiro & Taxas", icon: DollarSign, desc: "Comissões, impostos e WhatsApp" },
        { id: 'importacao', label: "Importação & CBM", icon: Ship, desc: "Capacidade de contêineres e DIFAL" },
        { id: 'modulos', label: "Módulos do ERP", icon: Layers, desc: "Recursos ativos e permissões" }
      ]
    },
    {
      title: "Sistema",
      items: [
        { id: 'modelos-de-dados', label: "Modelos de Dados", icon: Database, desc: "Estruturas e tabelas" },
        { id: 'organizacao-acessos', label: "Organização & Acessos", icon: ShieldCheck, desc: "Pessoas, responsabilidades e coberturas" },
        { id: 'auditoria', label: "Auditoria do Sistema", icon: ShieldCheck, desc: "Ações, alterações e rastreabilidade" }
      ]
    }
  ]

  const activeItem = SETTINGS_SECTIONS.flatMap(s => s.items).find(i => i.id === activeTab) || SETTINGS_SECTIONS[0].items[0]

  const renderContent = () => {
    switch (activeTab) {
      case 'perfil': return <ProfileSettings />
      case 'geral': return <GeneralSettings />
      case 'financeiro': return <ConfigSettings />
      case 'importacao': return <ImportacaoSettings />
      case 'modelos-de-dados': return <DataModelsSettings />
      case 'modulos': return <ModuleSettings />
      case 'organizacao-acessos': return <OrganizationAccessSettings />
      case 'auditoria': return <AuditSettings />
      default: return <ProfileSettings />
    }
  }

  return (
    <div className="min-h-screen bg-white text-foreground p-4 sm:p-6 lg:p-8 space-y-6">
      
      {/* ── Header Executivo ── */}
      <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                Configurações do Sistema
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5 shadow-2xs">
                <Sliders className="w-3 h-3" />
                GESTÃO GLOBAL & PREFERÊNCIAS
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Gerencie preferências de usuário, dados da empresa, taxas de marketplaces e infraestrutura.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 px-3 py-1.5 rounded-lg border border-border">
            <span>Seção ativa:</span>
            <strong className="text-foreground flex items-center gap-1">
              <activeItem.icon className="w-3.5 h-3.5 text-primary" />
              {activeItem.label}
            </strong>
          </div>
        </div>
      </div>

      {/* ── Layout em 2 Colunas: Sidebar de Configurações + Painel de Conteúdo ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Sidebar Navigation (3.5 cols) */}
        <div className="lg:col-span-3 space-y-5">
          <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs space-y-4 sticky top-6">
            {SETTINGS_SECTIONS.map((section, idx) => (
              <div key={idx} className="space-y-1.5">
                <h3 className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase px-2.5">
                  {section.title}
                </h3>
                <div className="space-y-1">
                  {section.items.map(item => {
                    const isActive = activeTab === item.id;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.id}
                        href={`/configuracoes?tab=${item.id}`}
                        className={cn(
                          "flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer group",
                          isActive 
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs" 
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                        )}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Icon className={cn("w-4 h-4 shrink-0 transition-colors", isActive ? "text-white dark:text-zinc-950" : "text-muted-foreground group-hover:text-foreground")} />
                          <span className="truncate">{item.label}</span>
                        </div>
                        {isActive && <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />}
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Painel de Conteúdo (8.5 cols) */}
        <div className="lg:col-span-9 space-y-6">
          <div className="animate-in fade-in duration-300">
            {renderContent()}
          </div>
        </div>

      </div>

    </div>
  )
}

