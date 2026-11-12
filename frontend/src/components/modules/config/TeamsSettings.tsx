'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { BareButton, Button } from "@/components/ui/button"
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { SearchInput } from '@/components/ui/search-input'
import { Spinner } from '@/components/ui/spinner'
import { StatusBadge } from '@/components/ui/status-badge'
import { MoreVertical, Plus, Download, Edit2, Archive, Trash2, Users } from 'lucide-react'
import { useTeams, useCreateTeam, useDeleteTeam } from '@/hooks/use-teams'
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
    return <div className="flex justify-center p-12"><Spinner size="lg" variant="muted" /></div>
  }

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground tracking-tight">{t('settingsModules.teams.teamManagement')}</h2>
          <p className="text-xs text-muted-foreground mt-1">{t('settingsModules.teams.teamManagementDesc')}</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            placeholder={t('settingsModules.teams.searchTeams') as string}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            size="sm"
            wrapperClassName="w-full sm:w-[260px]"
          />
          <Button variant="outline" size="sm" className="h-8 gap-2">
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
                    <Button size="sm" className="h-8 gap-2" onClick={handleCreateTeam} disabled={createTeam.isPending}>
                        {createTeam.isPending && <Spinner size="sm" variant="current" />}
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
          <Card key={team.id} className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden group">
            <CardContent className="p-5">
              <div className="flex items-start justify-between mb-2.5">
                <h3 className="font-semibold text-foreground text-sm tracking-tight">{team.name}</h3>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <BareButton type="button" className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-white/[0.06] data-[state=open]:bg-zinc-100 dark:data-[state=open]:bg-white/[0.08] data-[state=open]:text-foreground transition-colors focus:outline-none cursor-pointer">
                      <MoreVertical className="h-4 w-4" />
                    </BareButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[180px]">
                    <DropdownMenuItem>
                      <Edit2 className="size-4" />
                      <span>Editar Equipe</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <Archive className="size-4" />
                      <span>Arquivar Equipe</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => handleDeleteTeam(team.id)}>
                      <Trash2 className="size-4" />
                      <span>Excluir Equipe</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              
              <p className="text-xs text-muted-foreground leading-relaxed mb-5 min-h-[36px]">
                {team.description || (t('settingsModules.teams.noDesc') as string)}
              </p>

              <div className="grid grid-cols-2 gap-6 mb-5">
                <div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1.5">{t('settingsModules.teams.managedBy')}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-mono font-bold border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-[#18181b] text-foreground">
                      --
                    </div>
                    <span className="text-xs text-foreground font-medium truncate">{t('settingsModules.teams.toBeDefined')}</span>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1.5">{t('settingsModules.teams.status')}</span>
                  <StatusBadge status="active">Ativo</StatusBadge>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
                <div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1.5">{t('settingsModules.teams.members')}</span>
                  <div className="flex items-center">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground h-6 font-mono tabular-nums">
                        <Users className="h-3.5 w-3.5 text-muted-foreground" />
                        {(team as any).member_count} membros
                      </div>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1.5">{t('settingsModules.teams.creationDate')}</span>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground h-6">
                    Recente
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredTeams.length === 0 && (
        <div className="card-surface-elevated py-16 text-center border border-dashed border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-zinc-50/70 dark:bg-[#18181b]">
          <p className="text-xs text-muted-foreground font-medium">{t('settingsModules.teams.noTeamsFound')}</p>
        </div>
      )}
    </div>
  )
}
