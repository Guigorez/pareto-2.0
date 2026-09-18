import { useState, useMemo } from 'react'
import { useTranslation } from '@/hooks/use-translation'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import {
    Plus, Shield, Trash2, Edit2, Loader2, X, Save,
    LayoutDashboard, Handshake, Wallet, Package, CheckSquare, Settings, Lock,
    ChevronDown, ChevronRight
} from 'lucide-react'
import { useRoles, useCreateRole, useDeleteRole, useUpdateRole, useUpdatePermissions, type Role, type Permission } from '@/hooks/use-roles'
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
    const updateRole = useUpdateRole()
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
        return <div className="flex items-center justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>
    }
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h2 className="text-xl font-semibold text-slate-900 tracking-tight">Funções e Permissões</h2>
                    <p className="text-sm text-slate-500 mt-1">Configure o nível de acesso e controle para proteger os recursos do sistema.</p>
                </div>
                <Button onClick={() => setIsCreating(true)} size="sm" className="gap-2 h-8" disabled={isCreating}>
                    <Plus className="h-4 w-4" />
                    Nova Função
                </Button>
            </div>

            {/* Create Role Form */}
            {isCreating && (
                <Card className="border-primary/30 bg-primary/5">
                    <CardContent className="pt-6">
                        <div className="flex items-end gap-4">
                            <div className="flex-1 space-y-2">
                                <Label className="text-sm font-semibold">{t('settingsModules.roles.roleName')}</Label>
                                <Input value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="Ex: Gerente de Vendas" className="bg-white h-8 text-xs" autoFocus />
                            </div>
                            <div className="flex-1 space-y-2">
                                <Label className="text-sm font-semibold">Descrição (opcional)</Label>
                                <Input value={newRoleDesc} onChange={(e) => setNewRoleDesc(e.target.value)} placeholder="Ex: Acesso total ao módulo de vendas" className="bg-white h-8 text-xs" />
                            </div>
                            <Button onClick={handleCreateRole} disabled={createRole.isPending} size="sm" className="gap-2 h-8">
                                {createRole.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                                Criar
                            </Button>
                            <Button variant="ghost" onClick={() => setIsCreating(false)} size="icon" className="h-8 w-8"><X className="h-4 w-4" /></Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="grid grid-cols-12 gap-6">
                {/* Left Panel: Role List */}
                <div className="col-span-3 space-y-2">
                    {roles?.length === 0 && !isCreating && (
                        <div className="text-center py-12 text-sm text-slate-500">
                            <Shield className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                            <p>Nenhuma função criada.</p>
                            <p className="text-xs mt-1">Clique em &quot;Nova Função&quot; para começar.</p>
                        </div>
                    )}
                    {roles?.map(role => (
                        <div
                            key={role.id}
                            onClick={() => selectRole(role)}
                            className={cn(
                                "w-full text-left px-4 py-3 rounded-lg border transition-all group cursor-pointer",
                                selectedRoleId === role.id
                                    ? "bg-primary text-white border-primary"
                                    : "bg-white border-slate-200 hover:border-slate-300"
                            )}
                        >
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className={cn("text-sm font-semibold", selectedRoleId === role.id ? "text-white" : "text-slate-800")}>
                                        {role.name}
                                    </p>
                                    {role.description && (
                                        <p className={cn("text-xs mt-0.5", selectedRoleId === role.id ? "text-white/70" : "text-slate-500")}>
                                            {role.description}
                                        </p>
                                    )}
                                </div>
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleDeleteRole(role.id) }}
                                    className={cn(
                                        "opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-100 transition-all",
                                        selectedRoleId === role.id ? "hover:bg-white/20" : ""
                                    )}
                                >
                                    <Trash2 className={cn("h-3.5 w-3.5", selectedRoleId === role.id ? "text-white" : "text-red-500")} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Right Panel: Permissions Editor */}
                <div className={cn("space-y-4", "col-span-9")}>
                    {selectedRole ? (
                        <Card className="h-full border-slate-200">
                            <CardHeader className="pb-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <CardTitle className="text-xl flex items-center gap-2">
                                            <Shield className="h-5 w-5 text-primary" />
                                            {selectedRole.name}
                                        </CardTitle>
                                        <CardDescription>{selectedRole.description || "Gerencie o acesso desta função"}</CardDescription>
                                    </div>
                                    <div className="flex gap-2">
                                         <Button variant="outline" size="sm" onClick={() => handleDeleteRole(selectedRole.id)} className="h-8">
                                             <Trash2 className="h-4 w-4 text-red-500 mr-2" />
                                             Excluir
                                         </Button>
                                         <Button size="sm" onClick={handleSavePermissions} disabled={!hasChanges || updatePermissions.isPending} className="h-8">
                                             {updatePermissions.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                                             Salvar Alterações
                                         </Button>
                                     </div>
                                </div>
                            </CardHeader>
                            <CardContent className="h-[600px] overflow-y-auto pr-6 pt-2">
                                <div className="space-y-3 pb-20">
                                    {Object.entries(GROUPED_CONTEXTS).map(([moduleName, contexts]) => {
                                        const isExpanded = expandedModules.includes(moduleName)
                                        const activeCount = contexts.filter(ctx => {
                                            const perm = editingPerms.find(p => p.resource === ctx.resource)
                                            return perm?.can_view
                                        }).length

                                        return (
                                            <div key={moduleName} className="border rounded-lg overflow-hidden bg-white">
                                                <button
                                                    onClick={() => toggleModule(moduleName)}
                                                    className={cn(
                                                        "w-full flex items-center justify-between p-4 transition-colors text-left focus:outline-none",
                                                        isExpanded ? "bg-slate-50/80 border-b" : "hover:bg-slate-50/50"
                                                    )}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className={cn(
                                                            "p-1.5 rounded-md transition-colors",
                                                            isExpanded ? "bg-primary/10 text-primary" : "bg-slate-100 text-slate-500"
                                                        )}>
                                                            <Lock className="h-4 w-4" />
                                                        </div>
                                                        <div>
                                                            <h3 className="font-semibold text-sm text-slate-800">{moduleName}</h3>
                                                            {!isExpanded && activeCount > 0 && (
                                                                <p className="text-[10px] text-primary font-medium mt-0.5">
                                                                    {activeCount} {activeCount === 1 ? 'funcionalidade ativa' : 'funcionalidades ativas'}
                                                                </p>
                                                            )}
                                                            {!isExpanded && activeCount === 0 && (
                                                                <p className="text-[10px] text-slate-400 mt-0.5">Nenhum acesso definido</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        {isExpanded && (
                                                            <div className="text-[10px] uppercase font-bold text-slate-400 mr-8 tracking-wider flex gap-8">
                                                                <span className="w-12 text-center">Visualizar</span>
                                                                <span className="w-12 text-center">Editar</span>
                                                                <span className="w-12 text-center">Excluir</span>
                                                            </div>
                                                        )}
                                                        {isExpanded ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                                                    </div>
                                                </button>

                                                {isExpanded && (
                                                    <div className="p-4 bg-white space-y-2 animate-in slide-in-from-top-2 duration-200">
                                                        {contexts.map((ctx: any) => {
                                                            const perm = editingPerms.find(p => p.resource === ctx.resource)
                                                            if (!perm) return null

                                                            return (
                                                                <div key={ctx.resource} className="flex items-center justify-between p-3 bg-slate-50/30 rounded-md border border-slate-100 hover:bg-slate-50 transition-colors">
                                                                    <div className="flex flex-col">
                                                                        <span className="text-sm font-medium text-slate-700">{ctx.subLabel}</span>
                                                                        <span className="text-[10px] text-slate-400 font-mono">{ctx.resource}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-8">
                                                                        <div className="flex items-center justify-center w-12">
                                                                            <Switch
                                                                                checked={perm.can_view}
                                                                                onCheckedChange={() => togglePermission(ctx.resource, 'can_view')}
                                                                                className="scale-90"
                                                                            />
                                                                        </div>
                                                                        <div className="flex items-center justify-center w-12">
                                                                            <Checkbox
                                                                                checked={perm.can_edit}
                                                                                onCheckedChange={() => togglePermission(ctx.resource, 'can_edit')}
                                                                                disabled={!perm.can_view}
                                                                            />
                                                                        </div>
                                                                        <div className="flex items-center justify-center w-12">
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
                        <div className="h-full flex items-center justify-center border-2 border-dashed rounded-lg bg-slate-50">
                            <div className="text-center text-slate-400">
                                <Settings className="h-12 w-12 mx-auto mb-2 opacity-50" />
                                <p>Selecione uma função para editar suas permissões</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
