'use client'

import { useTranslation } from '@/hooks/use-translation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MembersSettings } from './MembersSettings'
import { RolesSettings } from './RolesSettings'
import { TeamsSettings } from './TeamsSettings'

export function UsersAndTeamsSettings() {
    const { t } = useTranslation()
    return (
        <Tabs defaultValue="teams" className="w-full">
            <div className="flex justify-start mb-8">
                <TabsList className="bg-slate-50 dark:bg-[#0a0a0a] p-1 h-11 rounded-[10px] border border-slate-100 dark:border-white/[0.04]">
                    <TabsTrigger 
                        value="users" 
                        className="text-[13px] font-medium px-6 h-9 rounded-md text-slate-500 dark:text-white/50 data-[state=active]:bg-white dark:data-[state=active]:bg-[#1a1a1a] data-[state=active]:text-slate-900 dark:data-[state=active]:text-[#ededed] data-[state=active]:shadow-[0_1px_3px_rgba(0,0,0,0.05)] dark:data-[state=active]:shadow-[0_1px_3px_rgba(0,0,0,0.5)] data-[state=active]:font-semibold transition-all"
                    >
                        Todos os Usuários
                    </TabsTrigger>
                    <TabsTrigger 
                        value="teams" 
                        className="text-[13px] font-medium px-6 h-9 rounded-md text-slate-500 dark:text-white/50 data-[state=active]:bg-white data-[state=active]:text-slate-900 dark:text-[#ededed] data-[state=active]:shadow-[0_1px_3px_rgba(0,0,0,0.05)] data-[state=active]:font-semibold transition-all"
                    >
                        Equipes
                    </TabsTrigger>
                    <TabsTrigger 
                        value="roles" 
                        className="text-[13px] font-medium px-6 h-9 rounded-md text-slate-500 dark:text-white/50 data-[state=active]:bg-white data-[state=active]:text-slate-900 dark:text-[#ededed] data-[state=active]:shadow-[0_1px_3px_rgba(0,0,0,0.05)] data-[state=active]:font-semibold transition-all"
                    >
                        Regras e Permissões
                    </TabsTrigger>
                </TabsList>
            </div>

            <TabsContent value="users" className="m-0 border-none p-0 outline-none animate-in fade-in duration-300">
                <MembersSettings />
            </TabsContent>
            
            <TabsContent value="teams" className="m-0 border-none p-0 outline-none animate-in fade-in duration-300">
                <TeamsSettings />
            </TabsContent>
            
            <TabsContent value="roles" className="m-0 border-none p-0 outline-none animate-in fade-in duration-300">
                <RolesSettings />
            </TabsContent>
        </Tabs>
    )
}
