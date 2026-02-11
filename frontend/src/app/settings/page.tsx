'use client'

import { useMemo, useState } from 'react'
import { Users, Shield, Mail, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useUserContext } from '@/context/UserContext'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigSettings } from '@/components/modules/config/ConfigSettings'


type TeamId = 'financeiro' | 'vendas' | 'marketing' | 'importacao'

const TEAM_OPTIONS: { id: TeamId; label: string }[] = [
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'vendas', label: 'Vendas' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'importacao', label: 'Importacao' },
]

export default function SettingsPage() {
  const { users, updateUserTeams, updateUserRole } = useUserContext()
  const [filterTeam, setFilterTeam] = useState<TeamId | 'all'>('all')

  const filteredUsers = useMemo(() => {
    if (filterTeam === 'all') return users
    return users.filter((u) => u.teams?.includes(filterTeam))
  }, [users, filterTeam])

  const toggleTeam = (userId: string, team: TeamId) => {
    const user = users.find((u) => u.id === userId)
    if (!user) return
    const current = user.teams || []
    const next = current.includes(team)
      ? current.filter((t) => t !== team)
      : [...current, team]
    updateUserTeams(userId, next as TeamId[])
  }

  const roleOptions = [
    { id: 'admin', label: 'Admin' },
    { id: 'supervisor', label: 'Supervisor' },
    { id: 'user', label: 'Usuario' }
  ]

  const handleRoleChange = (userId: string, role: 'admin' | 'supervisor' | 'user') => {
    updateUserRole(userId, role)
  }

  return (
    <div className="max-w-[1400px] mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Configuracoes</h1>
          <p className="text-sm text-slate-500">Gerencie usuários, permissões e parâmetros globais do sistema.</p>
        </div>
      </div>

      <Tabs defaultValue="users" className="space-y-6">
        <TabsList>
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" />
            Usuarios
          </TabsTrigger>
          <TabsTrigger value="financial" className="gap-2">
            <Settings2 className="h-4 w-4" />
            Parametros Financeiros
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <div className="flex items-center justify-between mb-4">
            <div className="flex-1" />
            <Button variant="outline" className="gap-2">
              <Users className="h-4 w-4" />
              Novo usuario
            </Button>
          </div>
          
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Shield className="h-4 w-4" />
                Equipe
              </div>
              <Select value={filterTeam} onValueChange={(val) => setFilterTeam(val as TeamId | 'all')}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Filtrar equipe" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {TEAM_OPTIONS.map((team) => (
                    <SelectItem key={team.id} value={team.id}>{team.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex-1" />

              <div className="relative w-[240px]">
                <Input placeholder="Buscar usuario" />
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Funcao</TableHead>
                  <TableHead>Equipes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-semibold text-slate-600">
                          {user.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
                        </div>
                        <span className="text-sm font-medium text-slate-800">{user.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <Mail className="h-3.5 w-3.5" />
                        {'email' in user ? user.email : ''}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Select value={user.role} onValueChange={(val) => handleRoleChange(user.id, val as any)}>
                        <SelectTrigger className="w-[160px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {roleOptions.map((role) => (
                            <SelectItem key={role.id} value={role.id}>{role.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-3">
                        {TEAM_OPTIONS.map((team) => (
                          <label key={team.id} className="flex items-center gap-2 text-sm text-slate-700">
                            <Checkbox
                              checked={user.teams?.includes(team.id) || false}
                              onCheckedChange={() => toggleTeam(user.id, team.id)}
                            />
                            {team.label}
                          </label>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="financial">
          <ConfigSettings />
        </TabsContent>
      </Tabs>
    </div>
  )

}
