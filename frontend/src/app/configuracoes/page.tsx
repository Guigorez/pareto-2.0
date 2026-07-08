'use client'

import { ConfigSettings } from '@/components/modules/config/ConfigSettings'
import { GeneralSettings } from '@/components/modules/config/GeneralSettings'
import { DataModelsSettings } from '@/components/modules/config/DataModelsSettings'
import { ModuleSettings } from '@/components/modules/config/ModuleSettings'
import { ProfileSettings } from '@/components/modules/config/ProfileSettings'
import { UsersAndTeamsSettings } from '@/components/modules/config/UsersAndTeamsSettings'
import { ImportacaoSettings } from '@/components/modules/config/ImportacaoSettings'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { Settings } from 'lucide-react'
import { useTranslation } from '@/hooks/use-translation'

export default function SettingsPage() {
  const { t } = useTranslation()
  const searchParams = useSearchParams()
  const activeTab = searchParams.get('tab') || 'perfil'

    const SETTINGS_SECTIONS = [
    {
      title: t("settingsPage.sections.personal"),
      items: [
        { id: 'perfil', label: t("settingsPage.items.profile") }
      ]
    },
    {
      title: t("settingsPage.sections.company"),
      items: [
        { id: 'geral', label: t("settingsPage.items.general") },
        { id: 'financeiro', label: t("settingsPage.items.financial") },
        { id: 'importacao', label: t("settingsPage.items.importacao") },
        { id: 'modulos', label: t("settingsPage.items.modules") }
      ]
    },
    {
      title: t("settingsPage.sections.system"),
      items: [
        { id: 'modelos-de-dados', label: t("settingsPage.items.dataModels") },
        { id: 'usuarios-equipes', label: t("settingsPage.items.usersTeams") }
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
      case 'perfil': return <ProfileSettings />
      case 'geral': return <GeneralSettings />
      case 'financeiro': return <ConfigSettings />
      case 'importacao': return <ImportacaoSettings />
      case 'modelos-de-dados': return <DataModelsSettings />
      case 'modulos': return <ModuleSettings />
      case 'usuarios-equipes': return <UsersAndTeamsSettings />
      default: return <ProfileSettings />
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-60px)] w-full">
      {/* Sidebar Navigation */}
      <div className="w-64 xl:w-72 flex-shrink-0 border-r border-[#ececf1] dark:border-white/[0.04] bg-[#fcfcfc] dark:bg-[#000000] overflow-y-auto">
        <div className="py-8 px-6 space-y-8">
          {SETTINGS_SECTIONS.map((section, idx) => (
            <div key={idx} className="space-y-3">
              <h3 className="text-[11px] font-bold tracking-wider text-slate-400 dark:text-white/40 uppercase">
                {section.title}
              </h3>
              <div className="space-y-0.5">
                {section.items.map(item => {
                  const isActive = activeTab === item.id;
                  return (
                    <Link
                      key={item.id}
                      href={`/configuracoes?tab=${item.id}`}
                      className={cn(
                        "block px-3 py-2 rounded-[8px] text-[13px] font-medium transition-all duration-200",
                    isActive 
                      ? "bg-white dark:bg-white/[0.04] text-slate-900 dark:text-[#ededed] shadow-sm border border-[#ececf1] dark:border-white/[0.08]" 
                      : "text-slate-600 dark:text-white/60 hover:bg-slate-100/60 dark:hover:bg-[#0a0a0a] hover:text-slate-900 dark:hover:text-[#ededed] border border-transparent"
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
  <div className="flex-1 overflow-y-auto bg-background dark:bg-[#000000] relative">
    <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-white/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />
    {/* Content Container */}
    <div className="relative z-10 p-8 xl:p-12 max-w-5xl">
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
        {renderContent()}
      </div>
    </div>
  </div>
</div>
  )
}
