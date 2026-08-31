'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Database, Server, Key, RefreshCw, Save, Loader2, AlertCircle, Eye } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import api from '@/services/api'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import ExplorerCanvas from '@/components/modules/config/VisualExplorer/ExplorerCanvas'

type SubTab = 'connection' | 'explorer'

export function DataModelsSettings() {
    const { t } = useTranslation()
    const [subTab, setSubTab] = useState<SubTab>('connection')

    return (
        <div className="space-y-4">
            {/* Sub-tab Navigation */}
            <div className="flex gap-1 p-1 bg-slate-200 dark:bg-white/[0.08] rounded-lg w-fit">
                <button
                    onClick={() => setSubTab('connection')}
                    className={cn(
                        "px-4 py-2 text-sm font-medium rounded-md transition-all",
                        subTab === 'connection'
                            ? "bg-white text-slate-900 dark:text-[#ededed] shadow-sm"
                            : "text-slate-500 dark:text-white/50 hover:text-slate-700"
                    )}
                >
                    <div className="flex items-center gap-2">
                        <Database className="h-4 w-4" />
                        Conexão
                    </div>
                </button>
                <button
                    onClick={() => setSubTab('explorer')}
                    className={cn(
                        "px-4 py-2 text-sm font-medium rounded-md transition-all",
                        subTab === 'explorer'
                            ? "bg-white text-slate-900 dark:text-[#ededed] shadow-sm"
                            : "text-slate-500 dark:text-white/50 hover:text-slate-700"
                    )}
                >
                    <div className="flex items-center gap-2">
                        <Eye className="h-4 w-4" />
                        Explorador de Metadados
                    </div>
                </button>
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

    useEffect(() => {
        if (configs) {
            const map: Record<string, string> = {}
            configs.forEach(c => { map[c.key] = c.value })
            setLocalConfigs(map)
        }
    }, [configs])

    const handleChange = (key: string, value: string) => {
        setLocalConfigs(prev => ({ ...prev, [key]: value }))
    }

    const handleTestConnection = async () => {
        setTesting(true)
        try {
            await api.get('/config/erp-meta')
            toast.success(t('settingsModules.dataModels.successConn') as string)
        } catch {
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
        return <div className="flex items-center justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400 dark:text-white/40" /></div>
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                                <Database className="h-5 w-5 text-primary" />
                                Banco de Dados Externo (SQL Server)
                            </CardTitle>
                            <CardDescription>{t('settingsModules.dataModels.externalDbDesc')}</CardDescription>
                        </div>
                        <Button variant="outline" size="sm" onClick={handleTestConnection} disabled={testing} className="gap-2">
                            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            {testing ? t('settingsModules.dataModels.testing') : t('settingsModules.dataModels.testConnection')}
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSave} className="grid gap-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="erp_server" className="text-slate-700 font-semibold">{t('settingsModules.dataModels.serverHost')}</Label>
                                <div className="relative">
                                    <Server className="absolute left-3 top-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                                    <Input id="erp_server" className="pl-9 bg-slate-50 dark:bg-[#0a0a0a]/50" placeholder="ex: 192.168.0.10" value={localConfigs['erp_server'] || ''} onChange={(e) => handleChange('erp_server', e.target.value)} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="erp_database" className="text-slate-700 font-semibold">{t('settingsModules.dataModels.dbName')}</Label>
                                <Input id="erp_database" placeholder="ex: AmbarAnimoShop" value={localConfigs['erp_database'] || ''} onChange={(e) => handleChange('erp_database', e.target.value)} className="bg-slate-50 dark:bg-[#0a0a0a]/50" />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="erp_user" className="text-slate-700 font-semibold">{t('settingsModules.dataModels.sqlUser')}</Label>
                                <Input id="erp_user" placeholder="sa" value={localConfigs['erp_user'] || ''} onChange={(e) => handleChange('erp_user', e.target.value)} className="bg-slate-50 dark:bg-[#0a0a0a]/50" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="erp_password" className="text-slate-700 font-semibold">{t('settingsModules.dataModels.password')}</Label>
                                <div className="relative">
                                    <Key className="absolute left-3 top-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                                    <Input id="erp_password" type="password" className="pl-9 bg-slate-50 dark:bg-[#0a0a0a]/50" placeholder="********" value={localConfigs['erp_password'] || ''} onChange={(e) => handleChange('erp_password', e.target.value)} />
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 pt-4 border-t">
                            <Button type="submit" disabled={updateConfig.isPending} className="gap-2 px-6">
                                {updateConfig.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Salvar Configurações
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <Card className="border-amber-100 bg-amber-50/50">
                <CardHeader>
                    <CardTitle className="text-sm font-medium text-amber-800 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        Segurança da Conexão
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-xs text-amber-700 leading-relaxed">
                        As credenciais de conexão são armazenadas no backend (arquivo <code className="bg-amber-100 px-1 rounded">.env</code>) e nunca expostas diretamente ao navegador.
                        Recomendamos o uso de um usuário SQL com permissões limitadas (ReadOnly).
                    </p>
                </CardContent>
            </Card>
        </div>
    )
}

function ExplorerTab() {
    return (
        <div className="rounded-xl border border-slate-100 dark:border-white/[0.08] overflow-hidden bg-white h-[calc(100dvh-12rem)] min-h-[420px] md:h-[calc(100vh-280px)]">
            <ExplorerCanvas />
        </div>
    )
}
