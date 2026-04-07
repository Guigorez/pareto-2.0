'use client'

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Search, MoreVertical, Plus, Calendar, Download, Edit2, Archive, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

// Mock Data
const MOCK_TEAMS = [
  {
    id: 't1',
    name: 'Time de Vendas B2B',
    description: 'Responsável por contas enterprise e fechamento de grandes parcerias. Quota: R$1.2M/trimestre.',
    manager: { name: 'Luciana Alves', initials: 'LA', color: 'bg-indigo-100 text-indigo-700' },
    status: { label: 'Ativo', variant: 'success' },
    membersCount: 6,
    memberInitials: ['LA', 'JS', 'MR', 'PF', 'CB'],
    createdAt: '23 Jan, 2026'
  },
  {
    id: 't2',
    name: 'Time de Marketing',
    description: 'Campanhas de aquisição, branding e parcerias estratégicas em todos os canais digitais.',
    manager: { name: 'Guilherme Andrade (Você)', initials: 'GA', color: 'bg-emerald-100 text-emerald-700' },
    status: { label: 'Ativo', variant: 'success' },
    membersCount: 6,
    memberInitials: ['GA', 'TS', 'RN', 'LG', 'MP'],
    createdAt: '18 Jan, 2026'
  },
  {
    id: 't3',
    name: 'Customer Success',
    description: 'Integração, retenção e suporte especializado para as principais contas (alto MRR).',
    manager: { name: 'Rafael Souza', initials: 'RS', color: 'bg-amber-100 text-amber-700' },
    status: { label: '1 Vaga', variant: 'warning' },
    membersCount: 5,
    memberInitials: ['RS', 'FD', 'AB', 'ML'],
    createdAt: '25 Dez, 2025'
  },
  {
    id: 't4',
    name: 'Suporte Técnico',
    description: 'Atendimento de primeiro e segundo nível, resolução de tickets e escalonamentos técnicos.',
    manager: { name: 'Carlos Magno', initials: 'CM', color: 'bg-rose-100 text-rose-700' },
    status: { label: 'Ativo', variant: 'success' },
    membersCount: 3,
    memberInitials: ['CM', 'BV'],
    createdAt: '31 Dez, 2025'
  }
]

export function TeamsSettings() {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredTeams = MOCK_TEAMS.filter(t => 
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    t.manager.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Gestão de Equipes</h2>
          <p className="text-sm text-slate-500 mt-1">Organize seu ambiente corporativo em equipes para facilitar colaboração.</p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Buscar equipes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 w-[260px] h-9 bg-white border-slate-200"
            />
            {/* Shortcut hint symbol if we want: */}
            <div className="absolute right-3 top-2.5 flex items-center gap-1">
              <kbd className="hidden sm:inline-flex h-4 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-[10px] font-medium text-slate-500">
                <span className="text-xs">⌘</span>K
              </kbd>
            </div>
          </div>
          <Button variant="outline" className="h-9 gap-2 w-full sm:w-auto text-slate-700 font-medium border-slate-200 bg-white">
            <Download className="h-4 w-4" />
            Exportar
          </Button>
          <Button className="h-9 gap-2 shadow-sm whitespace-nowrap">
            <Plus className="h-4 w-4" />
            Nova Equipe
          </Button>
        </div>
      </div>

      {/* Teams Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
        {filteredTeams.map((team) => (
          <Card key={team.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow bg-white rounded-xl overflow-hidden group">
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold text-slate-900 text-[15px]">{team.name}</h3>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors focus:outline-none">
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
                    <DropdownMenuItem className="cursor-pointer text-red-600 focus:text-red-700 focus:bg-red-50">
                      <Trash2 className="h-4 w-4 mr-2" /> Excluir Equipe
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              
              <p className="text-[13px] text-slate-500 leading-relaxed mb-6 min-h-[40px]">
                {team.description}
              </p>

              <div className="grid grid-cols-2 gap-6 mb-6">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">Gerenciado por</span>
                  <div className="flex items-center gap-2">
                    <div className={cn("h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold ring-2 ring-white", team.manager.color)}>
                      {team.manager.initials}
                    </div>
                    <span className="text-sm text-slate-700 font-medium truncate">{team.manager.name}</span>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">Status</span>
                  <span className={cn(
                    "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold",
                    team.status.variant === 'success' ? "bg-emerald-50 text-emerald-700 border border-emerald-200/50" : "bg-amber-50 text-amber-700 border border-amber-200/50"
                  )}>
                    {team.status.label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 border-t border-slate-100 pt-4">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">Membros</span>
                  <div className="flex items-center">
                    <div className="flex -space-x-2">
                      {team.memberInitials.slice(0, 4).map((initials, i) => (
                        <div 
                          key={i} 
                          className="h-7 w-7 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-slate-600 z-10 hover:z-20 transition-transform hover:scale-110"
                          style={{ zIndex: 10 - i }}
                        >
                          {initials}
                        </div>
                      ))}
                      {team.membersCount > 4 && (
                        <div 
                          className="h-7 w-7 rounded-full bg-slate-50 border-2 border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-500 z-0"
                        >
                          +{team.membersCount - 4}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block mb-2">Data de Criação</span>
                  <div className="flex items-center gap-1.5 text-sm font-medium text-slate-600 h-7">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {team.createdAt}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredTeams.length === 0 && (
        <div className="py-20 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50">
          <p className="text-slate-500 font-medium">Nenhuma equipe encontrada para a sua busca.</p>
        </div>
      )}
    </div>
  )
}
