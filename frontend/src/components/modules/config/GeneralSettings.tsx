'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from "@/components/ui/button"
import { Spinner } from '@/components/ui/spinner'
import { Building2, Save, Plus, Trash2, ImageIcon, Upload, Mail, FileText } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { useTranslation } from '@/hooks/use-translation'
import { toast } from 'sonner'

interface ExpandableItem {
  label: string
  value: string
}

function ExpandableField({
  title,
  subtitle,
  icon: Icon,
  configPrefix,
  configs,
  onSave,
  placeholderValue,
}: {
  title: string
  subtitle: string
  icon: React.ComponentType<{ className?: string }>
  configPrefix: string
  configs: Record<string, string>
  onSave: (items: ExpandableItem[]) => Promise<void>
  placeholderValue: string
}) {
  const { t } = useTranslation()
  const [items, setItems] = useState<ExpandableItem[]>([])
  const [saving, setSaving] = useState(false)

  const configKeysSignature = useMemo(() => {
    const relevant: string[] = []
    for (let i = 0; i < 10; i++) {
      relevant.push(configs[`${configPrefix}_${i}_value`] || '')
      relevant.push(configs[`${configPrefix}_${i}_label`] || '')
    }
    return relevant.join(';')
  }, [configs, configPrefix])

  useEffect(() => {
    const loaded: ExpandableItem[] = []
    for (let i = 0; i < 10; i++) {
      const val = configs[`${configPrefix}_${i}_value`]
      if (val !== undefined && val !== '') {
        loaded.push({
          label: configs[`${configPrefix}_${i}_label`] || '',
          value: val,
        })
      }
    }
    if (loaded.length === 0) {
      loaded.push({ label: (t('settingsModules.general.main') as string) || 'Principal', value: '' })
    }
    setItems(loaded)
  }, [configKeysSignature, configPrefix, t])

  const addItem = () => {
    setItems((prev) => [...prev, { label: '', value: '' }])
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      setItems([{ label: 'Principal', value: '' }])
      return
    }
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const updateItem = (index: number, field: 'label' | 'value', val: string) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: val } : item)))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(items)
      toast.success(`${title} atualizado com sucesso`)
    } catch {
      toast.error(`Erro ao salvar ${title}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
      <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] py-3.5 px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <CardTitle className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <Icon className="w-4 h-4 text-muted-foreground" />
            {title}
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            {subtitle}
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addItem}
          className="h-8 text-xs gap-1.5 shrink-0"
        >
          <Plus className="h-3 w-3" />
          Adicionar linha
        </Button>
      </CardHeader>
      <CardContent className="p-5 space-y-3">
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 p-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]"
            >
              <div className="w-36 shrink-0">
                <Input
                  placeholder="Rótulo (ex: Matriz)"
                  value={item.label}
                  onChange={(e) => updateItem(idx, 'label', e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex-1">
                <Input
                  placeholder={placeholderValue}
                  value={item.value}
                  onChange={(e) => updateItem(idx, 'value', e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeItem(idx)}
                className="h-8 w-8 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                title="Remover linha"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="gap-1.5 h-8 text-xs font-medium"
          >
            {saving ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
            Salvar {title}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function GeneralSettings() {
  const { data: configs, isLoading } = useAppConfigs()
  const { t } = useTranslation()
  const updateConfig = useUpdateConfig()
  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [savingInfo, setSavingInfo] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (configs) {
      const configMap: Record<string, string> = {}
      configs.forEach((c) => {
        configMap[c.key] = c.value
      })
      setLocalConfigs(configMap)
      if (configMap['company_logo_base64']) {
        setLogoPreview(configMap['company_logo_base64'])
      }
    }
  }, [configs])

  const handleChange = (key: string, value: string) => {
    setLocalConfigs((prev) => ({ ...prev, [key]: value }))
  }

  const handleSaveCompanyInfo = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingInfo(true)
    const keysToSave = ['company_name', 'company_trading_name']
    try {
      for (const key of keysToSave) {
        await updateConfig.mutateAsync({ key, value: localConfigs[key] || '', description: '' })
      }
      toast.success(t('settingsModules.general.successUpdate') as string || 'Informações corporativas atualizadas')
    } catch {
      toast.error('Erro ao atualizar informações corporativas')
    } finally {
      setSavingInfo(false)
    }
  }

  const handleExpandableSave = async (prefix: string, items: ExpandableItem[]) => {
    // Clear old items up to 10
    for (let i = 0; i < 10; i++) {
      await updateConfig.mutateAsync({ key: `${prefix}_${i}_value`, value: '', description: '' }).catch(() => {})
      await updateConfig.mutateAsync({ key: `${prefix}_${i}_label`, value: '', description: '' }).catch(() => {})
    }
    // Save new items
    for (let i = 0; i < items.length; i++) {
      if (items[i].value.trim()) {
        await updateConfig.mutateAsync({
          key: `${prefix}_${i}_value`,
          value: items[i].value,
          description: `${prefix} ${i}`,
        })
        await updateConfig.mutateAsync({
          key: `${prefix}_${i}_label`,
          value: items[i].label,
          description: `${prefix} ${i} label`,
        })
      }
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
        await updateConfig.mutateAsync({
          key: 'company_logo_base64',
          value: base64,
          description: 'Logo da Empresa',
        })
        toast.success('Logotipo atualizado com sucesso')
      } catch {
        toast.error('Erro ao salvar logotipo')
      }
    }
    reader.readAsDataURL(file)
  }

  if (isLoading) {
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-xs text-muted-foreground">
        <Spinner size="md" variant="muted" />
        <span>Carregando dados da empresa...</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* ── Header da Seção ── */}
      <div>
        <h2 className="text-base font-semibold tracking-tight text-foreground">Empresa & Identidade</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configurações jurídicas, razão social, logotipo corporativo e dados de contato oficiais.
        </p>
      </div>

      {/* ── Card 1: Identidade e Logotipo ── */}
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] py-3.5 px-5">
          <CardTitle className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <Building2 className="w-4 h-4 text-muted-foreground" />
            Identidade da Empresa
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {t('settingsModules.general.companyInfoDesc') || 'Razão social e identidade visual aplicadas aos relatórios e notas fiscais.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 space-y-6">
          <form onSubmit={handleSaveCompanyInfo} className="space-y-6">
            {/* Logotipo Dropzone */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="card-surface-elevated h-20 w-32 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#18181b] flex items-center justify-center cursor-pointer hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors overflow-hidden shrink-0 group p-1"
                title="Clique para enviar ou trocar logotipo"
              >
                {logoPreview ? (
                  <img src={logoPreview} alt="Logo da Empresa" className="h-full w-full object-contain" />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-muted-foreground group-hover:text-foreground transition-colors">
                    <ImageIcon className="h-6 w-6" />
                    <span className="text-[10px] font-medium">Logotipo</span>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {t('settingsModules.general.companyLogo') || 'Logotipo Oficial'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('settingsModules.general.logoHelp') || 'Formato PNG transparente ou JPG de alta resolução. Máx. 2MB.'}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {logoPreview ? 'Trocar logotipo' : 'Enviar logotipo'}
                  </Button>
                  <Input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    className="hidden"
                    onChange={handleLogoUpload}
                  />
                </div>
              </div>
            </div>

            {/* Inputs de Nomes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="company_name" className="text-xs font-medium text-foreground">
                  {t('settingsModules.general.companyName') || 'Razão Social'}
                </Label>
                <Input
                  id="company_name"
                  placeholder="Ex: Pareto Comércio de Importações LTDA"
                  value={localConfigs['company_name'] || ''}
                  onChange={(e) => handleChange('company_name', e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="company_trading_name" className="text-xs font-medium text-foreground">
                  {t('settingsModules.general.tradingName') || 'Nome Fantasia'}
                </Label>
                <Input
                  id="company_trading_name"
                  placeholder="Ex: Pareto"
                  value={localConfigs['company_trading_name'] || ''}
                  onChange={(e) => handleChange('company_trading_name', e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
              <Button type="submit" disabled={savingInfo} size="sm" className="gap-2 h-8 text-xs font-medium">
                {savingInfo ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
                Salvar Informações
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Card 2: CNPJs ── */}
      <ExpandableField
        title="CNPJs Cadastrados"
        subtitle="Unidades, matriz e filiais utilizadas para conciliação fiscal e compras."
        icon={FileText}
        configPrefix="cnpj"
        configs={localConfigs}
        onSave={(items) => handleExpandableSave('cnpj', items)}
        placeholderValue="00.000.000/0001-00"
      />

      {/* ── Card 3: E-mails Corporativos ── */}
      <ExpandableField
        title="E-mails Oficiais de Contato"
        subtitle="Endereços para notificações automáticas de faturamento e alertas do sistema."
        icon={Mail}
        configPrefix="email_contato"
        configs={localConfigs}
        onSave={(items) => handleExpandableSave('email_contato', items)}
        placeholderValue="contato@empresa.com"
      />
    </div>
  )
}

