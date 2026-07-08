'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Building2, Save, Loader2, Plus, X, ImageIcon, Upload } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { useTranslation } from '@/hooks/use-translation'
import { toast } from 'sonner'

interface ExpandableItem {
    label: string
    value: string
}

function ExpandableField({ title, configPrefix, configs, onSave }: {
    title: string
    configPrefix: string
    configs: Record<string, string>
    onSave: (items: ExpandableItem[]) => Promise<void>
}) {
    const { t } = useTranslation()
    const [items, setItems] = useState<ExpandableItem[]>([])
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        const loaded: ExpandableItem[] = []
        // Load items from configs: prefix_0_value, prefix_0_label, prefix_1_value, etc.
        for (let i = 0; i < 10; i++) {
            const val = configs[`${configPrefix}_${i}_value`]
            if (val !== undefined) {
                loaded.push({
                    label: configs[`${configPrefix}_${i}_label`] || '',
                    value: val,
                })
            }
        }
        if (loaded.length === 0) {
            loaded.push({ label: t('settingsModules.general.main') as string, value: '' })
        }
        setItems(loaded)
    }, [configs, configPrefix])

    const addItem = () => {
        setItems(prev => [...prev, { label: '', value: '' }])
    }

    const removeItem = (index: number) => {
        if (items.length <= 1) return
        setItems(prev => prev.filter((_, i) => i !== index))
    }

    const updateItem = (index: number, field: 'label' | 'value', val: string) => {
        setItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: val } : item))
    }

    const handleSave = async () => {
        setSaving(true)
        try {
            await onSave(items)
            toast.success(t('settingsModules.general.successSave', { title }) as string)
        } catch {
            toast.error(t('settingsModules.general.errorSave', { title }) as string)
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <Label className="text-slate-700 font-semibold">{title}</Label>
                <Button type="button" variant="ghost" size="sm" onClick={addItem} className="gap-1 h-7 text-xs text-primary hover:text-primary">
                    <Plus className="h-3 w-3" />
                    Adicionar
                </Button>
            </div>
            <div className="space-y-2">
                {items.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                        <Input
                            placeholder={t('settingsModules.general.labelPlaceholder') as string}
                            value={item.label}
                            onChange={(e) => updateItem(idx, 'label', e.target.value)}
                            className="w-36 bg-slate-50 dark:bg-[#0a0a0a]/50 text-xs h-9"
                        />
                        <Input
                            placeholder={configPrefix === 'cnpj' ? '00.000.000/0000-00' : 'email@empresa.com'}
                            value={item.value}
                            onChange={(e) => updateItem(idx, 'value', e.target.value)}
                            className="flex-1 bg-slate-50 dark:bg-[#0a0a0a]/50 h-9"
                        />
                        {items.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" onClick={() => removeItem(idx)} className="h-9 w-9 text-slate-400 dark:text-white/40 hover:text-red-500">
                                <X className="h-3.5 w-3.5" />
                            </Button>
                        )}
                    </div>
                ))}
            </div>
            <div className="flex justify-end">
                <Button type="button" size="sm" variant="outline" onClick={handleSave} disabled={saving} className="gap-1.5 text-xs">
                    {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                    Salvar {title}
                </Button>
            </div>
        </div>
    )
}

export function GeneralSettings() {
    const { data: configs, isLoading } = useAppConfigs()
    const { t } = useTranslation()
    const updateConfig = useUpdateConfig()
    const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
    const [logoPreview, setLogoPreview] = useState<string | null>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (configs) {
            const configMap: Record<string, string> = {}
            configs.forEach(c => { configMap[c.key] = c.value })
            setLocalConfigs(configMap)
            if (configMap['company_logo_base64']) {
                setLogoPreview(configMap['company_logo_base64'])
            }
        }
    }, [configs])

    const handleChange = (key: string, value: string) => {
        setLocalConfigs(prev => ({ ...prev, [key]: value }))
    }

    const handleSaveCompanyInfo = async (e: React.FormEvent) => {
        e.preventDefault()
        const keysToSave = ['company_name', 'company_trading_name']
        try {
            for (const key of keysToSave) {
                await updateConfig.mutateAsync({ key, value: localConfigs[key] || "", description: '' })
            }
            toast.success(t('settingsModules.general.successUpdate') as string)
        } catch {
            toast.error('Erro ao atualizar')
        }
    }

    const handleExpandableSave = async (prefix: string, items: ExpandableItem[]) => {
        // First, clear old items (up to 10)
        for (let i = 0; i < 10; i++) {
            await updateConfig.mutateAsync({ key: `${prefix}_${i}_value`, value: '', description: '' }).catch(() => { })
            await updateConfig.mutateAsync({ key: `${prefix}_${i}_label`, value: '', description: '' }).catch(() => { })
        }
        // Save new items
        for (let i = 0; i < items.length; i++) {
            await updateConfig.mutateAsync({ key: `${prefix}_${i}_value`, value: items[i].value, description: `${prefix} ${i}` })
            await updateConfig.mutateAsync({ key: `${prefix}_${i}_label`, value: items[i].label, description: `${prefix} ${i} label` })
        }
    }

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (file.size > 2 * 1024 * 1024) {
            toast.error('Imagem muito grande. Máximo 2MB.')
            return
        }

        const reader = new FileReader()
        reader.onload = async () => {
            const base64 = reader.result as string
            setLogoPreview(base64)
            try {
                await updateConfig.mutateAsync({ key: 'company_logo_base64', value: base64, description: 'Logo da Empresa' })
                toast.success('Logo atualizada')
            } catch {
                toast.error('Erro ao salvar logo')
            }
        }
        reader.readAsDataURL(file)
    }

    if (isLoading) {
        return <div className="flex items-center justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400 dark:text-white/40" /></div>
    }

    return (
        <div className="space-y-6">
            {/* Logo + Company Name */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <Building2 className="h-5 w-5 text-primary" />
                        Informações da Empresa
                    </CardTitle>
                    <CardDescription>{t('settingsModules.general.companyInfoDesc')}</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSaveCompanyInfo} className="space-y-6">
                        {/* Logo Upload */}
                        <div className="flex items-center gap-6">
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className="h-20 w-20 rounded-xl border-2 border-dashed border-slate-200 dark:border-white/[0.08] flex items-center justify-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all overflow-hidden group"
                            >
                                {logoPreview ? (
                                    <img src={logoPreview} alt="Logo" className="h-full w-full object-contain p-1" />
                                ) : (
                                    <ImageIcon className="h-8 w-8 text-slate-300 group-hover:text-primary/50 transition-colors" />
                                )}
                            </div>
                            <div>
                                <p className="text-sm font-semibold text-slate-800 dark:text-[#ededed]">{t('settingsModules.general.companyLogo')}</p>
                                <p className="text-xs text-slate-500 dark:text-white/50 mt-0.5">{t('settingsModules.general.logoHelp')}</p>
                                <Button type="button" variant="outline" size="sm" className="mt-2 gap-1.5 text-xs h-7" onClick={() => fileInputRef.current?.click()}>
                                    <Upload className="h-3 w-3" />
                                    {logoPreview ? t('settingsModules.general.changeLogo') : t('settingsModules.general.uploadLogo')}
                                </Button>
                                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleLogoUpload} />
                            </div>
                        </div>

                        {/* Company Names */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="company_name" className="text-slate-700 font-semibold">{t('settingsModules.general.companyName')}</Label>
                                <Input id="company_name" placeholder="Ex: Animo Shop LTDA" value={localConfigs['company_name'] || ''} onChange={(e) => handleChange('company_name', e.target.value)} className="bg-slate-50 dark:bg-[#0a0a0a]/50" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="company_trading_name" className="text-slate-700 font-semibold">{t('settingsModules.general.tradingName')}</Label>
                                <Input id="company_trading_name" placeholder="Ex: Animo Shop" value={localConfigs['company_trading_name'] || ''} onChange={(e) => handleChange('company_trading_name', e.target.value)} className="bg-slate-50 dark:bg-[#0a0a0a]/50" />
                            </div>
                        </div>

                        <div className="flex justify-end pt-4 border-t">
                            <Button type="submit" disabled={updateConfig.isPending} className="gap-2 px-8">
                                {updateConfig.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Salvar Informações
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Expandable CNPJ */}
            <Card>
                <CardContent className="pt-6">
                    <ExpandableField
                        title={t('settingsModules.general.cnpj') as string}
                        configPrefix="cnpj"
                        configs={localConfigs}
                        onSave={(items) => handleExpandableSave('cnpj', items)}
                    />
                </CardContent>
            </Card>

            {/* Expandable Email de Contato */}
            <Card>
                <CardContent className="pt-6">
                    <ExpandableField
                        title={t('settingsModules.general.contactEmail') as string}
                        configPrefix="email_contato"
                        configs={localConfigs}
                        onSave={(items) => handleExpandableSave('email_contato', items)}
                    />
                </CardContent>
            </Card>


        </div>
    )
}
