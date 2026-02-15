'use client'

import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Users, Mail, Search, Shield, Loader2 } from 'lucide-react'
import { useMembers } from '@/hooks/use-members'
import { useRoles } from '@/hooks/use-roles'
import { useAssignRole } from '@/hooks/use-members'
import { toast } from 'sonner'
import type { Member } from '@/hooks/use-members'

const MOCK_MEMBERS: Member[] = [
    { id: 1, email: 'carla.mendes@animoshop.com', full_name: 'Carla Mendes', is_active: true, is_superuser: false, role_id: null, avatar_base64: null },
    { id: 2, email: 'rafael.costa@animoshop.com', full_name: 'Rafael Costa', is_active: true, is_superuser: false, role_id: null, avatar_base64: null },
    { id: 3, email: 'juliana.souza@animoshop.com', full_name: 'Juliana Souza', is_active: true, is_superuser: false, role_id: null, avatar_base64: null },
    { id: 4, email: 'lucas.oliveira@animoshop.com', full_name: 'Lucas Oliveira', is_active: true, is_superuser: false, role_id: null, avatar_base64: null },
    { id: 5, email: 'mariana.alves@animoshop.com', full_name: 'Mariana Alves', is_active: false, is_superuser: false, role_id: null, avatar_base64: null },
]

export function MembersSettings() {
    const { data: apiMembers, isLoading: loadingMembers } = useMembers()
    const { data: roles, isLoading: loadingRoles } = useRoles()
    const assignRole = useAssignRole()
    const [search, setSearch] = useState('')

    const members = apiMembers && apiMembers.length > 0 ? apiMembers : MOCK_MEMBERS

    const filteredMembers = useMemo(() => {
        if (!members) return []
        if (!search) return members
        const q = search.toLowerCase()
        return members.filter(m =>
            m.full_name?.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
        )
    }, [members, search])

    const handleRoleChange = async (userId: number, roleId: string) => {
        try {
            await assignRole.mutateAsync({ userId, roleId: roleId === 'none' ? null : parseInt(roleId) })
            toast.success('Função atualizada')
        } catch {
            toast.error('Erro ao atualizar função')
        }
    }

    if (loadingMembers || loadingRoles) {
        return <div className="flex items-center justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Membros da Equipe</h2>
                <Button className="gap-2">
                    <Users className="h-4 w-4" />
                    Novo Membro
                </Button>
            </div>

            <Card>
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-4">
                        <div className="relative flex-1 max-w-sm">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                            <Input
                                placeholder="Buscar por nome ou email..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pl-9 h-9"
                            />
                        </div>
                        <div className="text-sm text-slate-500">
                            {filteredMembers.length} membro{filteredMembers.length !== 1 ? 's' : ''}
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="rounded-lg border border-slate-100 overflow-hidden">
                        <Table>
                            <TableHeader className="bg-slate-50">
                                <TableRow>
                                    <TableHead className="font-semibold text-slate-700">Usuário</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Email</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Função</TableHead>
                                    <TableHead className="font-semibold text-slate-700">Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredMembers.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-8 text-center text-sm text-slate-500">
                                            {members?.length === 0 ? 'Nenhum membro cadastrado' : 'Nenhum resultado encontrado'}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredMembers.map((member) => (
                                        <TableRow key={member.id} className="hover:bg-slate-50/50">
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <div className="h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600 border border-slate-200">
                                                        {member.full_name?.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || '??'}
                                                    </div>
                                                    <span className="text-sm font-semibold text-slate-800">{member.full_name || '—'}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                                                    {member.email}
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
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${member.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                                    <span className={`h-1.5 w-1.5 rounded-full ${member.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                                    {member.is_active ? 'Ativo' : 'Inativo'}
                                                </span>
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
