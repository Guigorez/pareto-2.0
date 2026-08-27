'use client'

import { useTranslation } from '@/hooks/use-translation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MembersSettings } from './MembersSettings'
import { RolesSettings } from './RolesSettings'
import { TeamsSettings } from './TeamsSettings'

export function UsersAndTeamsSettings() {
    const { t } = useTranslation()
    return (
        <Tabs defaultValue="teams" className="w-full space-y-6">
            <div className="flex justify-start">
                <TabsList className="bg-muted/50 p-1 h-auto rounded-xl border border-border gap-1 shadow-2xs">
                    <TabsTrigger 
                        value="users" 
                        className="text-xs font-semibold px-4 py-2 rounded-lg data-[state=active]:bg-zinc-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-zinc-950 data-[state=active]:shadow-2xs transition-all cursor-pointer"
                    >
                        Todos os Usuários
                    </TabsTrigger>
                    <TabsTrigger 
                        value="teams" 
                        className="text-xs font-semibold px-4 py-2 rounded-lg data-[state=active]:bg-zinc-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-zinc-950 data-[state=active]:shadow-2xs transition-all cursor-pointer"
                    >
                        Equipes
                    </TabsTrigger>
                    <TabsTrigger 
                        value="roles" 
                        className="text-xs font-semibold px-4 py-2 rounded-lg data-[state=active]:bg-zinc-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-zinc-950 data-[state=active]:shadow-2xs transition-all cursor-pointer"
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
