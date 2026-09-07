'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    Database,
    Server,
    Key,
    RefreshCw,
    Save,
    Loader2,
    AlertCircle,
    Eye,
    EyeOff,
    CheckCircle2,
    XCircle,
    ShieldCheck,
    Layers
} from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import api from '@/services/api'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useTranslation } from '@/hooks/use-translation'
import ExplorerCanvas from '@/components/modules/config/VisualExplorer/ExplorerCanvas'

type SubTab = 'connection' | 'explorer'

export function DataModelsSettings() {
    const { t } = useTranslation()
    const [subTab, setSubTab] = useState<SubTab>('connection')

    return (
        <div className="space-y-6">
            {/* Modern Sub-Tab Navigation Bar */}
            <div className="flex items-center justify-between border-b border-border pb-4">
                <div className="flex items-center gap-1.5 p-1 bg-muted/40 rounded-lg border border-border/60">
                    <button
                        type="button"
                        onClick={() => setSubTab('connection')}
                        className={cn(
                            "flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-all",
                            subTab === 'connection'
                                ? "bg-background text-foreground shadow-2xs font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <Database className="h-3.5 w-3.5" />
                        Conexão ERP (SQL Server)
                    </button>
                    <button
                        type="button"
                        onClick={() => setSubTab('explorer')}
                        className={cn(
                            "flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-all",
                            subTab === 'explorer'
                                ? "bg-background text-foreground shadow-2xs font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <Layers className="h-3.5 w-3.5" />
                        Explorador de Metadados
                    </button>
                </div>

                <Badge variant="outline" className="hidden sm:inline-flex text-[11px] gap-1 text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    Camada Segura de Dados
                </Badge>
            </div>

            {subTab === 'connection' && <ConnectionTab />}
            {subTab === 'explorer' && <ExplorerTab />}
        </div>
    )
}

function ConnectionTab() {
    const { t } = useTranslation()
    const { data: configs, isLoading } = useAppConfigs()
    const updateConfig = useUpdateConfig()
    const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
    const [testing, setTesting] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [connStatus, setConnStatus] = useState<'idle' | 'success' | 'error'>('idle')

    useEffect(() => {
        if (configs) {
            const map: Record<string, string> = {}
            configs.forEach(c => { map[c.key] = c.value })
            setLocalConfigs(map)
        }
    }, [configs])

    const handleChange = (key: string, value: string) => {
        setLocalConfigs(prev => ({ ...prev, [key]: value }))
        setConnStatus('idle')
    }

    const handleTestConnection = async () => {
        setTesting(true)
        try {
            await api.get('/config/erp-meta')
            setConnStatus('success')
            toast.success(t('settingsModules.dataModels.successConn') as string)
        } catch {
            setConnStatus('error')
            toast.error(t('settingsModules.dataModels.errorConn') as string)
        } finally {
            setTesting(false)
        }
    }

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault()
        const keys = ['erp_server', 'erp_database', 'erp_user', 'erp_password']
        try {
            for (const key of keys) {
                await updateConfig.mutateAsync({ key, value: localConfigs[key] || "", description: '' })
            }
            toast.success(t('settingsModules.dataModels.successSave') as string)
        } catch {
            toast.error(t('settingsModules.dataModels.errorSave') as string)
        }
    }

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center p-16 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                <p className="text-xs text-muted-foreground">Carregando credenciais do banco...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <Card className="rounded-xl border border-border bg-card shadow-2xs">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                <Database className="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <CardTitle className="text-base font-bold text-foreground">
                                        Banco de Dados Externo (SQL Server)
                                    </CardTitle>
                                    {connStatus === 'success' && (
                                        <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20 text-[10px] gap-1">
                                            <CheckCircle2 className="h-3 w-3" /> Conectado
                                        </Badge>
                                    )}
                                    {connStatus === 'error' && (
                                        <Badge variant="outline" className="text-destructive bg-destructive/10 border-destructive/20 text-[10px] gap-1">
                                            <XCircle className="h-3 w-3" /> Falha
                                        </Badge>
                                    )}
                                </div>
                                <CardDescription className="text-xs text-muted-foreground">
                                    {t('settingsModules.dataModels.externalDbDesc')}
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleTestConnection}
                            disabled={testing}
                            className="gap-2 shrink-0 h-9"
                        >
                            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                            {testing ? t('settingsModules.dataModels.testing') : t('settingsModules.dataModels.testConnection')}
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <form onSubmit={handleSave} className="space-y-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                                <Label htmlFor="erp_server" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.dataModels.serverHost')}
                                </Label>
                                <div className="relative">
                                    <Server className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                                    <Input
                                        id="erp_server"
                                        className="pl-9 font-mono text-sm h-9 bg-background"
                                        placeholder="ex: 192.168.0.10:1433"
                                        value={localConfigs['erp_server'] || ''}
                                        onChange={(e) => handleChange('erp_server', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                                <Label htmlFor="erp_database" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.dataModels.dbName')}
                                </Label>
                                <div className="relative">
                                    <Database className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                                    <Input
                                        id="erp_database"
                                        placeholder="ex: AmbarAnimoShop"
                                        value={localConfigs['erp_database'] || ''}
                                        onChange={(e) => handleChange('erp_database', e.target.value)}
                                        className="pl-9 font-mono text-sm h-9 bg-background"
                                    />
                                </div>
                            </div>

                            <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                                <Label htmlFor="erp_user" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.dataModels.sqlUser')}
                                </Label>
                                <Input
                                    id="erp_user"
                                    placeholder="ex: sa ou readonly_user"
                                    value={localConfigs['erp_user'] || ''}
                                    onChange={(e) => handleChange('erp_user', e.target.value)}
                                    className="font-mono text-sm h-9 bg-background"
                                />
                            </div>

                            <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                                <Label htmlFor="erp_password" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.dataModels.password')}
                                </Label>
                                <div className="relative">
                                    <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                                    <Input
                                        id="erp_password"
                                        type={showPassword ? "text" : "password"}
                                        className="pl-9 pr-10 font-mono text-sm h-9 bg-background"
                                        placeholder="••••••••••••"
                                        value={localConfigs['erp_password'] || ''}
                                        onChange={(e) => handleChange('erp_password', e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    >
                                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <Button type="submit" disabled={updateConfig.isPending} className="gap-2 px-5 h-9">
                                {updateConfig.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                Salvar Configurações
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Security Notice Card */}
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-foreground flex items-start gap-3">
                <AlertCircle className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                        Segurança da Conexão & Credenciais
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                        As credenciais de conexão são armazenadas de forma encriptada no backend e nunca expostas diretamente no navegador.
                        Recomendamos sempre o provisionamento de um usuário SQL com permissões estritas de leitura (<code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">db_datareader</code>).
                    </p>
                </div>
            </div>
        </div>
    )
}

function ExplorerTab() {
    return (
        <div className="rounded-xl border border-border overflow-hidden bg-card h-[calc(100dvh-12rem)] min-h-[480px] md:h-[calc(100vh-280px)] shadow-2xs">
            <ExplorerCanvas />
        </div>
    )
}
