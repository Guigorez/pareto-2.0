import { useState } from 'react'
import { useTranslation } from '@/hooks/use-translation'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { BareButton, Button } from "@/components/ui/button"
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Spinner } from '@/components/ui/spinner'
import {
    Plus, Shield, Trash2, X, Save,
    Settings, Lock,
    ChevronDown, ChevronRight
} from 'lucide-react'
import { useRoles, useCreateRole, useDeleteRole, useUpdatePermissions, type Role, type Permission } from '@/hooks/use-roles'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { PERMISSIONS } from '@/config/permissions'

// Generate Permissions from Registry
const ROUTE_CONTEXTS = Object.values(PERMISSIONS).map(routeKey => ({
    resource: routeKey, // e.g., "Vendas / Pedidos"
    label: routeKey
}))

// Helper to group by Module (First part of the string)
const GROUPED_CONTEXTS = ROUTE_CONTEXTS.reduce((acc, ctx) => {
    const [moduleName, subContext] = ctx.resource.split(' / ')
    if (!acc[moduleName]) acc[moduleName] = []
    acc[moduleName].push({ ...ctx, subLabel: subContext })
    return acc
}, {} as Record<string, any[]>)

export function RolesSettings() {
    const { t } = useTranslation()
    const { data: roles, isLoading } = useRoles()
    const createRole = useCreateRole()
    const deleteRole = useDeleteRole()
    const updatePermissions = useUpdatePermissions()

    const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null)
    const [isCreating, setIsCreating] = useState(false)
    const [newRoleName, setNewRoleName] = useState('')
    const [newRoleDesc, setNewRoleDesc] = useState('')
    const [editingPerms, setEditingPerms] = useState<Permission[]>([])
    const [hasChanges, setHasChanges] = useState(false)
    const [expandedModules, setExpandedModules] = useState<string[]>([])

    const toggleModule = (module: string) => {
        setExpandedModules(prev =>
            prev.includes(module)
                ? prev.filter(m => m !== module)
                : [...prev, module]
        )
    }

    const selectedRole = roles?.find(r => r.id === selectedRoleId)

    const selectRole = (role: Role) => {
        setSelectedRoleId(role.id)

        // Initialize permissions state, merging with existing
        const initialPerms = ROUTE_CONTEXTS.map(ctx => {
            const existing = role.permissions.find(p => p.resource === ctx.resource)
            return {
                resource: ctx.resource,
                can_view: existing?.can_view ?? false,
                can_edit: existing?.can_edit ?? false,
                can_delete: existing?.can_delete ?? false,
            }
        })

        setEditingPerms(initialPerms)
        setHasChanges(false)
    }

    const handleCreateRole = async () => {
        if (!newRoleName.trim()) {
            toast.error('Nome da função é obrigatório')
            return
        }
        try {
            const created = await createRole.mutateAsync({
                name: newRoleName.trim(),
                description: newRoleDesc.trim() || undefined,
                permissions: ROUTE_CONTEXTS.map(ctx => ({
                    resource: ctx.resource,
                    can_view: false,
                    can_edit: false,
                    can_delete: false,
                }))
            })
            setIsCreating(false)
            setNewRoleName('')
            setNewRoleDesc('')
            selectRole(created)
            toast.success(`Função "${created.name}" criada`)
        } catch {
            toast.error('Erro ao criar função')
        }
    }

    const handleDeleteRole = async (id: number) => {
        try {
            await deleteRole.mutateAsync(id)
            if (selectedRoleId === id) {
                setSelectedRoleId(null)
                setEditingPerms([])
            }
            toast.success('Função excluída')
        } catch {
            toast.error('Erro ao excluir função')
        }
    }

    const togglePermission = (resource: string, field: 'can_view' | 'can_edit' | 'can_delete') => {
        setEditingPerms(prev =>
            prev.map(p => {
                if (p.resource !== resource) return p
                const updated = { ...p, [field]: !p[field] }
                // if enabling edit or delete, auto-enable view
                if ((field === 'can_edit' || field === 'can_delete') && updated[field]) {
                    updated.can_view = true
                }
                // if disabling view, disable all
                if (field === 'can_view' && !updated.can_view) {
                    updated.can_edit = false
                    updated.can_delete = false
                }
                return updated
            })
        )
        setHasChanges(true)
    }

    const handleSavePermissions = async () => {
        if (!selectedRoleId) return
        try {
            await updatePermissions.mutateAsync({ roleId: selectedRoleId, permissions: editingPerms })
            setHasChanges(false)
            toast.success('Permissões atualizadas')
        } catch {
            toast.error('Erro ao salvar permissões')
        }
    }

    if (isLoading) {
        return <div className="flex items-center justify-center p-12"><Spinner size="lg" variant="muted" /></div>
    }
    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">Funções e Permissões</h2>
                    <p className="text-xs text-muted-foreground mt-1">Configure o nível de acesso e controle para proteger os recursos do sistema.</p>
                </div>
                <Button onClick={() => setIsCreating(true)} size="sm" className="gap-2 h-8 w-fit" disabled={isCreating}>
                    <Plus className="h-4 w-4" />
                    Nova Função
                </Button>
            </div>

            {/* Create Role Form */}
            {isCreating && (
                <Card className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.03] shadow-xs">
                    <CardContent className="pt-5">
                        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                            <div className="flex-1 space-y-1.5">
                                <Label className="text-xs font-medium">{t('settingsModules.roles.roleName')}</Label>
                                <Input value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="Ex: Gerente de Vendas" className="h-8 text-xs" autoFocus />
                            </div>
                            <div className="flex-1 space-y-1.5">
                                <Label className="text-xs font-medium">Descrição (opcional)</Label>
                                <Input value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} placeholder="Ex: Acesso total ao módulo de vendas" className="h-8 text-xs" />
                            </div>
                            <div className="flex items-center gap-2">
                                <Button onClick={handleCreateRole} disabled={createRole.isPending} size="sm" className="gap-2 h-8">
                                    {createRole.isPending ? <Spinner size="sm" variant="current" /> : <Plus className="h-4 w-4" />}
                                    Criar
                                </Button>
                                <Button variant="ghost" onClick={() => setIsCreating(false)} size="icon" className="h-8 w-8"><X className="h-4 w-4" /></Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Panel: Role List */}
                <div className="lg:col-span-3 space-y-2">
                    {roles?.length === 0 && !isCreating && (
                        <div className="text-center py-12 text-xs text-muted-foreground">
                            <Shield className="h-9 w-9 text-muted-foreground/50 mx-auto mb-3" />
                            <p>Nenhuma função criada.</p>
                            <p className="text-[11px] mt-1">Clique em &quot;Nova Função&quot; para começar.</p>
                        </div>
                    )}
                    {roles?.map(role => (
                        <div
                            key={role.id}
                            onClick={() => selectRole(role)}
                            className={cn(
                                "w-full text-left px-3.5 py-3 rounded-xl border transition-colors group cursor-pointer",
                                selectedRoleId === role.id
                                    ? "bg-indigo-500/10 border-indigo-500/30 text-foreground"
                                    : "bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700"
                            )}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-foreground truncate">
                                        {role.name}
                                    </p>
                                    {role.description && (
                                        <p className="text-xs mt-0.5 text-muted-foreground line-clamp-2">
                                            {role.description}
                                        </p>
                                    )}
                                </div>
                                <BareButton
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleDeleteRole(role.id) }}
                                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-rose-500/10 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </BareButton>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Right Panel: Permissions Editor */}
                <div className="lg:col-span-9 space-y-4">
                    {selectedRole ? (
                        <Card className="h-full rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                            <CardHeader className="pb-4">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div>
                                        <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
                                            <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                            {selectedRole.name}
                                        </CardTitle>
                                        <CardDescription className="text-xs mt-0.5">{selectedRole.description || "Gerencie o acesso desta função"}</CardDescription>
                                    </div>
                                    <div className="flex gap-2">
                                         <Button variant="outline" size="sm" onClick={() => handleDeleteRole(selectedRole.id)} className="h-8 gap-1.5">
                                             <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                                             Excluir
                                         </Button>
                                         <Button size="sm" onClick={handleSavePermissions} disabled={!hasChanges || updatePermissions.isPending} className="h-8 gap-1.5">
                                             {updatePermissions.isPending ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
                                             Salvar Alterações
                                         </Button>
                                     </div>
                                </div>
                            </CardHeader>
                            <CardContent className="h-[600px] overflow-y-auto pr-5 pt-2">
                                <div className="space-y-3 pb-20">
                                    {Object.entries(GROUPED_CONTEXTS).map(([moduleName, contexts]) => {
                                        const isExpanded = expandedModules.includes(moduleName)
                                        const activeCount = contexts.filter(ctx => {
                                            const perm = editingPerms.find(p => p.resource === ctx.resource)
                                            return perm?.can_view
                                        }).length

                                        return (
                                            <div key={moduleName} className="border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl overflow-hidden bg-white dark:bg-[#131316]">
                                                <BareButton
                                                    type="button"
                                                    onClick={() => toggleModule(moduleName)}
                                                    className={cn(
                                                        "w-full flex items-center justify-between p-3.5 transition-colors text-left focus:outline-none cursor-pointer",
                                                        isExpanded ? "bg-zinc-50/70 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80" : "hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                                                    )}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className={cn(
                                                            "p-1.5 rounded-md transition-colors",
                                                            isExpanded ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" : "bg-zinc-100 dark:bg-[#18181b] text-muted-foreground"
                                                        )}>
                                                            <Lock className="h-4 w-4" />
                                                        </div>
                                                        <div>
                                                            <h3 className="font-semibold text-sm text-foreground">{moduleName}</h3>
                                                            {!isExpanded && activeCount > 0 && (
                                                                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium font-mono tabular-nums mt-0.5">
                                                                    {activeCount} {activeCount === 1 ? 'funcionalidade ativa' : 'funcionalidades ativas'}
                                                                </p>
                                                            )}
                                                            {!isExpanded && activeCount === 0 && (
                                                                <p className="text-[11px] text-muted-foreground mt-0.5">Nenhum acesso definido</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        {isExpanded && (
                                                            <div className="hidden sm:flex text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mr-8 gap-8">
                                                                <span className="w-14 text-center">Visualizar</span>
                                                                <span className="w-14 text-center">Editar</span>
                                                                <span className="w-14 text-center">Excluir</span>
                                                            </div>
                                                        )}
                                                        {isExpanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                                                    </div>
                                                </BareButton>

                                                {isExpanded && (
                                                    <div className="p-3.5 bg-white dark:bg-[#131316] space-y-2">
                                                        {contexts.map((ctx: any) => {
                                                            const perm = editingPerms.find(p => p.resource === ctx.resource)
                                                            if (!perm) return null

                                                            return (
                                                                <div key={ctx.resource} className="flex items-center justify-between p-3 bg-zinc-50/70 dark:bg-[#18181b] rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60 transition-colors">
                                                                    <div className="flex flex-col min-w-0 pr-3">
                                                                        <span className="text-xs font-medium text-foreground">{ctx.subLabel}</span>
                                                                        <span className="text-[10px] text-muted-foreground font-mono truncate">{ctx.resource}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-8 shrink-0">
                                                                        <div className="flex items-center justify-center w-14">
                                                                            <Switch
                                                                                checked={perm.can_view}
                                                                                onCheckedChange={() => togglePermission(ctx.resource, 'can_view')}
                                                                                className="scale-90"
                                                                            />
                                                                        </div>
                                                                        <div className="flex items-center justify-center w-14">
                                                                            <Checkbox
                                                                                checked={perm.can_edit}
                                                                                onCheckedChange={() => togglePermission(ctx.resource, 'can_edit')}
                                                                                disabled={!perm.can_view}
                                                                            />
                                                                        </div>
                                                                        <div className="flex items-center justify-center w-14">
                                                                            <Checkbox
                                                                                checked={perm.can_delete}
                                                                                onCheckedChange={() => togglePermission(ctx.resource, 'can_delete')}
                                                                                disabled={!perm.can_view}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="h-full min-h-[320px] flex items-center justify-center border border-dashed border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-zinc-50/70 dark:bg-[#18181b]">
                            <div className="text-center text-muted-foreground">
                                <Settings className="h-10 w-10 mx-auto mb-2 opacity-50" />
                                <p className="text-xs">Selecione uma função para editar suas permissões</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
