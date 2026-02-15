'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Database, Server, Key, RefreshCw, CheckCircle2, Save, Loader2, AlertCircle } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import api from '@/services/api'
import { toast } from 'sonner'

export function ERPIntegrationSettings() {
    const { data: configs, isLoading } = useAppConfigs()
    const updateConfig = useUpdateConfig()
    const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
    const [testing, setTesting] = useState(false)

    useEffect(() => {
        if (configs) {
            const configMap: Record<string, string> = {}
            configs.forEach(c => {
                configMap[c.key] = c.value
            })
            setLocalConfigs(configMap)
        }
    }, [configs])

    const handleChange = (key: string, value: string) => {
        setLocalConfigs(prev => ({ ...prev, [key]: value }))
    }

    const handleTestConnection = async () => {
        setTesting(true)
        try {
            // Tenta buscar os metadados. Se falhar, a conexão está ruim.
            await api.get('/config/erp-meta')
            toast.success('Conexão com AtonERP (SQL Server) estabelecida com sucesso!')
        } catch (error) {
            toast.error('Falha ao conectar com o ERP. Verifique as credenciais.')
        } finally {
            setTesting(false)
        }
    }

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault()

        const keysToSave = ['erp_server', 'erp_database', 'erp_user', 'erp_password']

        try {
            // Sequencial para evitar race conditions no backend se houver
            for (const key of keysToSave) {
                await updateConfig.mutateAsync({
                    key,
                    value: localConfigs[key] || "",
                    description: getDesc(key)
                })
            }
            toast.success('Configurações de integração salvas')
        } catch (error) {
            toast.error('Erro ao salvar configurações de integração')
        }
    }

    const getDesc = (key: string) => {
        switch (key) {
            case 'erp_server': return 'Endereço do servidor SQL Server (AtonERP)'
            case 'erp_database': return 'Nome do banco de dados do ERP'
            case 'erp_user': return 'Usuário para conexão (ReadOnly recomendado)'
            case 'erp_password': return 'Senha do banco de dados'
            default: return ''
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-slate-900 font-bold">
                                <Database className="h-5 w-5 text-primary" />
                                AtonERP (SQL Server)
                            </CardTitle>
                            <CardDescription>
                                Configure a conexão direta com o banco de dados do ERP para sincronização.
                            </CardDescription>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleTestConnection}
                            disabled={testing}
                            className="gap-2"
                        >
                            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            {testing ? 'Testando...' : 'Testar Conexão'}
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSave} className="grid gap-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="erp_server" className="text-slate-700 font-semibold">Servidor / Host</Label>
                                <div className="relative">
                                    <Server className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <Input
                                        id="erp_server"
                                        className="pl-9 bg-slate-50/50"
                                        placeholder="ex: 192.168.0.10"
                                        value={localConfigs['erp_server'] || ''}
                                        onChange={(e) => handleChange('erp_server', e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="erp_database" className="text-slate-700 font-semibold">Nome do Banco</Label>
                                <Input
                                    id="erp_database"
                                    placeholder="ex: AmbarAnimoShop"
                                    value={localConfigs['erp_database'] || ''}
                                    onChange={(e) => handleChange('erp_database', e.target.value)}
                                    className="bg-slate-50/50"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="erp_user" className="text-slate-700 font-semibold">Usuário (SQL Auth)</Label>
                                <Input
                                    id="erp_user"
                                    placeholder="sa"
                                    value={localConfigs['erp_user'] || ''}
                                    onChange={(e) => handleChange('erp_user', e.target.value)}
                                    className="bg-slate-50/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="erp_password" className="text-slate-700 font-semibold">Senha</Label>
                                <div className="relative">
                                    <Key className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <Input
                                        id="erp_password"
                                        type="password"
                                        className="pl-9 bg-slate-50/50"
                                        placeholder="********"
                                        value={localConfigs['erp_password'] || ''}
                                        onChange={(e) => handleChange('erp_password', e.target.value)}
                                    />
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
                        As credenciais do ERP são utilizadas apenas para leitura de dados (SELECT).
                        Recomendamos o uso de um usuário SQL com permissões limitadas (ReadOnly) para garantir a integridade dos dados originais.
                        Estas credenciais são salvas no banco de dados local do Pareto ERP.
                    </p>
                </CardContent>
            </Card>
        </div>
    )
}
