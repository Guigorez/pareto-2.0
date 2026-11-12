'use client'
import { useTranslation } from '@/hooks/use-translation'

import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { SearchInput } from '@/components/ui/search-input'
import { Spinner } from '@/components/ui/spinner'
import { StatusBadge } from '@/components/ui/status-badge'
import { Mail, Plus } from 'lucide-react'
import { useMembers, useAssignRole, useCreateMember } from '@/hooks/use-members'
import { useRoles } from '@/hooks/use-roles'
import { toast } from 'sonner'

export function MembersSettings() {
    const { t } = useTranslation()
    const { data: members, isLoading: loadingMembers } = useMembers()
    const { data: roles, isLoading: loadingRoles } = useRoles()
    const assignRole = useAssignRole()
    const createMember = useCreateMember()
    const [search, setSearch] = useState('')
    
    // Modal state
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [newMemberName, setNewMemberName] = useState('')
    const [newMemberEmail, setNewMemberEmail] = useState('')
    const [newMemberRole, setNewMemberRole] = useState<string>('none')

    const filteredMembers = useMemo(() => {
        if (!members) return []
        if (!search) return members
        const q = search.toLowerCase()
        return members.filter(m =>
            m.full_name?.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
        )
    }, [members, search])

    const handleRoleChange = async (userId: string, roleId: string) => {
        try {
            await assignRole.mutateAsync({ userId, roleId: roleId === 'none' ? null : parseInt(roleId) })
            toast.success('Função atualizada')
        } catch {
            toast.error('Erro ao atualizar função')
        }
    }

    const handleCreateMember = async () => {
        if (!newMemberName.trim() || !newMemberEmail.trim()) {
            toast.error('Preencha os dados do membro')
            return
        }
        if (!newMemberEmail.endsWith('@animoshop.com.br')) {
            toast.error('Email deve ser corporativo (@animoshop.com.br)')
            return
        }

        try {
            await createMember.mutateAsync({
                full_name: newMemberName.trim(),
                email: newMemberEmail.trim(),
                role_id: newMemberRole === 'none' ? null : parseInt(newMemberRole)
            })
            toast.success('Membro criado com sucesso')
            setIsCreateModalOpen(false)
            setNewMemberName('')
            setNewMemberEmail('')
            setNewMemberRole('none')
        } catch (error: any) {
            toast.error(error.response?.data?.detail || 'Erro ao criar membro')
        }
    }

    if (loadingMembers || loadingRoles) {
        return <div className="flex items-center justify-center p-12"><Spinner size="lg" variant="muted" /></div>
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">Membros da Equipe</h2>
                    <p className="text-xs text-muted-foreground mt-1">Gerencie os usuários ativos e seus níveis de acesso no espaço de trabalho.</p>
                </div>
                <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
                    <DialogTrigger asChild>
                        <Button size="sm" className="gap-2 h-8">
                            <Plus className="h-4 w-4" />
                            Novo Membro
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Adicionar Novo Membro</DialogTitle>
                            <DialogDescription>
                                O membro receberá acesso via Magic Link. Utilize o e-mail corporativo.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label>Nome Completo</Label>
                                <Input 
                                    placeholder="Ex: Ana Silva" 
                                    value={newMemberName} 
                                    onChange={(e) => setNewMemberName(e.target.value)}
                                    className="h-8 text-xs"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Email</Label>
                                <Input 
                                    type="email" 
                                    placeholder="nome@animoshop.com.br" 
                                    value={newMemberEmail} 
                                    onChange={(e) => setNewMemberEmail(e.target.value)}
                                    className="h-8 text-xs"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Função (Acesso)</Label>
                                <Select value={newMemberRole} onValueChange={setNewMemberRole}>
                                    <SelectTrigger size="sm" className="h-8 text-xs">
                                        <SelectValue placeholder="Selecione uma função" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Sem função (Acesso bloqueado)</SelectItem>
                                        {roles?.map(role => (
                                            <SelectItem key={role.id} value={role.id.toString()}>
                                                {role.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" size="sm" className="h-8" onClick={() => setIsCreateModalOpen(false)}>Cancelar</Button>
                            <Button size="sm" className="h-8 gap-2" onClick={handleCreateMember} disabled={createMember.isPending}>
                                {createMember.isPending && <Spinner size="sm" variant="current" />}
                                Criar Membro
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <CardHeader className="pb-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                        <SearchInput
                            placeholder="Buscar por nome ou email..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onClear={() => setSearch('')}
                            size="sm"
                            wrapperClassName="flex-1 max-w-sm"
                        />
                        <div className="text-xs font-mono tabular-nums text-muted-foreground">
                            {filteredMembers.length} membro{filteredMembers.length !== 1 ? 's' : ''}
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316]">
                        <Table>
                            <TableHeader className="bg-zinc-50/70 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80">
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Usuário</TableHead>
                                    <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Nickname</TableHead>
                                    <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Função</TableHead>
                                    <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredMembers.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                                            {members?.length === 0 ? t('settingsModules.usersTeams.noMembers') : t('settingsModules.usersTeams.noResults')}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredMembers.map((member) => (
                                        <TableRow key={member.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <div className="h-9 w-9 overflow-hidden rounded-full bg-zinc-100 dark:bg-[#18181b] flex items-center justify-center text-xs font-mono font-bold text-zinc-700 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800/80">
                                                        {member.avatar_base64 ? (
                                                            <img src={member.avatar_base64} alt="Avatar" className="h-full w-full object-cover" />
                                                        ) : (
                                                            member.full_name?.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase() || '??'
                                                        )}
                                                    </div>
                                                    <span className="text-sm font-medium text-foreground">{member.full_name || '—'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                    {member.nickname ? (
                                                        <span className="font-medium text-foreground">@{member.nickname}</span>
                                                    ) : (
                                                        <>
                                                            <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                                                            {member.email}
                                                        </>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Select
                                                    value={member.role_id?.toString() || 'none'}
                                                    onValueChange={(val) => handleRoleChange(member.id, val)}
                                                >
                                                    <SelectTrigger className="w-[160px] h-8 text-xs">
                                                        <SelectValue placeholder="Sem função" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="none" className="text-xs">Sem função</SelectItem>
                                                        {roles?.map(role => (
                                                            <SelectItem key={role.id} value={role.id.toString()} className="text-xs">
                                                                {role.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge status={member.is_active ? 'active' : 'inactive'}>
                                                    {member.is_active ? 'Ativo' : 'Inativo'}
                                                </StatusBadge>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

