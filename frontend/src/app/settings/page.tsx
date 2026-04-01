'use client'

import { ConfigSettings } from '@/components/modules/config/ConfigSettings'
import { GeneralSettings } from '@/components/modules/config/GeneralSettings'
import { DataModelsSettings } from '@/components/modules/config/DataModelsSettings'
import { ModuleSettings } from '@/components/modules/config/ModuleSettings'
import { ProfileSettings } from '@/components/modules/config/ProfileSettings'
import { MembersSettings } from '@/components/modules/config/MembersSettings'
import { RolesSettings } from '@/components/modules/config/RolesSettings'
import { ImportacaoSettings } from '@/components/modules/config/ImportacaoSettings'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { Settings } from 'lucide-react'

export default function SettingsPage() {
  const searchParams = useSearchParams()
  const activeTab = searchParams.get('tab') || 'profile'

  const SETTINGS_SECTIONS = [
    {
      title: "CONFIGURAÇÕES PESSOAIS",
      items: [
        { id: 'profile', label: 'Meu Perfil' }
      ]
    },
    {
      title: "CONFIGURAÇÕES DA EMPRESA",
      items: [
        { id: 'general', label: 'Informações Gerais' },
        { id: 'financial', label: 'Dados Financeiros' },
        { id: 'importacao', label: 'Importações' },
        { id: 'modules', label: 'Gestão de Módulos' }
      ]
    },
    {
      title: "SISTEMA E DADOS",
      items: [
        { id: 'data-models', label: 'Modelos de Dados' },
        { id: 'members', label: 'Membros da Equipe' },
        { id: 'roles', label: 'Regras e Permissões' }
      ]
    }
  ]

  const getActiveTabLabel = () => {
    for (const section of SETTINGS_SECTIONS) {
      const item = section.items.find(i => i.id === activeTab)
      if (item) return item.label
    }
    return 'Perfil'
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'profile': return <ProfileSettings />
      case 'general': return <GeneralSettings />
      case 'financial': return <ConfigSettings />
      case 'importacao': return <ImportacaoSettings />
      case 'data-models': return <DataModelsSettings />
      case 'modules': return <ModuleSettings />
      case 'members': return <MembersSettings />
      case 'roles': return <RolesSettings />
      default: return <ProfileSettings />
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-60px)] w-full">
      {/* Sidebar Navigation */}
      <div className="w-64 xl:w-72 flex-shrink-0 border-r border-[#ececf1] bg-[#fcfcfc] overflow-y-auto">
        <div className="py-8 px-6 space-y-8">
          {SETTINGS_SECTIONS.map((section, idx) => (
            <div key={idx} className="space-y-3">
              <h3 className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                {section.title}
              </h3>
              <div className="space-y-0.5">
                {section.items.map(item => {
                  const isActive = activeTab === item.id;
                  return (
                    <Link
                      key={item.id}
                      href={`/settings?tab=${item.id}`}
                      className={cn(
                        "block px-3 py-2 rounded-[8px] text-[13px] font-medium transition-all duration-200",
                        isActive 
                          ? "bg-white text-indigo-950 shadow-sm border border-[#ececf1]" 
                          : "text-slate-600 hover:bg-slate-100/60 hover:text-slate-900 border border-transparent"
                      )}
                    >
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto bg-background">
        {/* Local Header (Data Brutalism) */}
        <div className="sticky top-0 z-10 flex items-center h-[60px] px-8 border-b border-[#ececf1] bg-background/80 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-medium text-[13px]">Configurações</span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-900 font-semibold text-[13px]">{getActiveTabLabel()}</span>
          </div>
        </div>

        {/* Content Container */}
        <div className="p-8 xl:p-12 max-w-5xl">
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
            {renderContent()}
          </div>
        </div>
      </div>
    </div>
  )
}
