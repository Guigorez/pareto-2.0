'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Search, MoreVertical, Plus, Download, Edit2, Archive, Trash2, Loader2, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTeams, useCreateTeam, useDeleteTeam, Team } from '@/hooks/use-teams'
import { toast } from 'sonner'

export function TeamsSettings() {
    const { t } = useTranslation()
  const [searchQuery, setSearchQuery] = useState('')
  const { data: teams, isLoading } = useTeams()
  const createTeam = useCreateTeam()
  const deleteTeam = useDeleteTeam()
  
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamDesc, setNewTeamDesc] = useState('')

  const handleCreateTeam = async () => {
    if (!newTeamName.trim()) {
      toast.error('O nome da equipe é obrigatório')
      return
    }
    try {
      await createTeam.mutateAsync({ name: newTeamName, description: newTeamDesc })
      toast.success('Equipe criada com sucesso')
      setIsCreateModalOpen(false)
      setNewTeamName('')
      setNewTeamDesc('')
    } catch (e) {
      toast.error('Erro ao criar equipe')
    }
  }

  const handleDeleteTeam = async (id: number) => {
    if (confirm('Tem certeza que deseja excluir esta equipe? Todos os membros perderão esse vínculo.')) {
      try {
        await deleteTeam.mutateAsync(id)
        toast.success('Equipe excluída')
      } catch (e) {
        toast.error('Erro ao excluir equipe')
      }
    }
  }

  const filteredTeams = (teams || []).filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (isLoading) {
    return <div className="flex justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>
  }

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">{t('settingsModules.teams.teamManagement')}</h2>
          <p className="text-sm text-slate-500 mt-1">{t('settingsModules.teams.teamManagementDesc')}</p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2 h-4 w-4 text-slate-400" />
            <Input
              placeholder={t('settingsModules.teams.searchTeams') as string}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 w-[260px] h-8 text-xs bg-white border-slate-200"
            />
            {/* Shortcut hint symbol if we want: */}
            <div className="absolute right-3 top-2 flex items-center gap-1">
              <kbd className="hidden sm:inline-flex h-4 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-[10px] font-medium text-slate-500">
                <span className="text-xs">⌘</span>K
              </kbd>
            </div>
          </div>
          <Button variant="outline" size="sm" className="h-8 gap-2 w-full sm:w-auto text-slate-700 font-medium border-slate-200 bg-white">
            <Download className="h-4 w-4" />
            Exportar
          </Button>
          <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-8 gap-2 whitespace-nowrap">
                <Plus className="h-4 w-4" />
                Nova Equipe
              </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('settingsModules.teams.newTeam')}</DialogTitle>
                    <DialogDescription>
                        Crie uma nova organização de membros para o sistema.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label>{t('settingsModules.teams.teamName')}</Label>
                        <Input 
                            placeholder="Ex: Time de Vendas B2B" 
                            value={newTeamName} 
                            onChange={(e) => setNewTeamName(e.target.value)}
                            className="h-8 text-xs"
                        />
                    </div>
                    <div className="space-y-2">
                        <Label>{t('settingsModules.teams.descOptional')}</Label>
                        <Input 
                            placeholder="Responsável por grandes parcerias..." 
                            value={newTeamDesc} 
                            onChange={(e) => setNewTeamDesc(e.target.value)}
                            className="h-8 text-xs"
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" size="sm" className="h-8" onClick={() => setIsCreateModalOpen(false)}>{t('settingsModules.teams.cancel')}</Button>
                    <Button size="sm" className="h-8" onClick={handleCreateTeam} disabled={createTeam.isPending}>
                        {createTeam.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Salvar
                    </Button>
                </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Teams Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
        {filteredTeams.map((team) => (
          <Card key={team.id} className="border-slate-200 transition-shadow bg-white rounded-xl overflow-hidden group">
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold text-slate-900 text-[15px]">{team.name}</h3>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="h-8 w-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors focus:outline-none">
                      <MoreVertical className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[180px]">
                    <DropdownMenuItem className="cursor-pointer">
                      <Edit2 className="h-4 w-4 mr-2 text-slate-500" /> Editar Equipe
                    </DropdownMenuItem>
                    <DropdownMenuItem className="cursor-pointer">
                      <Archive className="h-4 w-4 mr-2 text-slate-500" /> Arquivar Equipe
                    </DropdownMenuItem>
                    <DropdownMenuItem className="cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50" onClick={() => handleDeleteTeam(team.id)}>
                      <Trash2 className="h-4 w-4 mr-2" /> Excluir Equipe
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              
              <p className="text-[13px] text-slate-500 leading-relaxed mb-6 min-h-[40px]">
                {team.description || "{t('settingsModules.teams.noDesc')}"}
              </p>

              <div className="grid grid-cols-2 gap-6 mb-6">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">{t('settingsModules.teams.managedBy')}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold ring-2 ring-white bg-slate-100 text-slate-700">
                      --
                    </div>
                    <span className="text-sm text-slate-700 font-medium truncate">{t('settingsModules.teams.toBeDefined')}</span>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">{t('settingsModules.teams.status')}</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/50">
                    Ativo
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 border-t border-slate-100 pt-4">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">{t('settingsModules.teams.members')}</span>
                  <div className="flex items-center">
                      <div className="flex items-center gap-1.5 text-sm font-medium text-slate-600 h-7">
                        <Users className="h-4 w-4 text-slate-400" />
                        {(team as any).member_count} membros
                      </div>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">{t('settingsModules.teams.creationDate')}</span>
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-600 h-7">
                    Recente
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredTeams.length === 0 && (
        <div className="py-20 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50">
          <p className="text-slate-500 font-medium">{t('settingsModules.teams.noTeamsFound')}</p>
        </div>
      )}
    </div>
  )
}
