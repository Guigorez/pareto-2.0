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

function SettingsPageContent() {
  const searchParams = useSearchParams()
  const activeTab = searchParams.get('tab') || 'profile'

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
    <div className="max-w-6xl mx-auto p-4 md:p-8">
      <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
        {renderContent()}
      </div>
    </div>
  )
}

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
export default function SettingsPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <SettingsPageContent />
        </Suspense>
    );
}
