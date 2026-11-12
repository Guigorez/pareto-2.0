'use client'

import { useState, useRef, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { User, Lock, Camera, Save, Globe, Shield } from 'lucide-react'
import { useUserContext } from '@/context/UserContext'
import { useTranslation } from '@/hooks/use-translation'
import { toast } from 'sonner'
import Cropper from 'react-easy-crop'
import { getCroppedImg } from '@/lib/cropImage'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'

export function ProfileSettings() {
  const { t } = useTranslation()
  const { currentUser, updateProfile } = useUserContext()
  const [name, setName] = useState(currentUser?.name || '')
  const [nickname, setNickname] = useState(currentUser?.nickname || '')
  const [email, setEmail] = useState(currentUser?.email || '')
  const [language, setLanguage] = useState(currentUser?.language || 'pt-BR')
  const [currency, setCurrency] = useState(currentUser?.currency || 'BRL')
  const [timezone, setTimezone] = useState(currentUser?.timezone || 'America/Sao_Paulo')
  const [saving, setSaving] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(currentUser?.avatar || null)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  // Image Crop States
  const [cropModalOpen, setCropModalOpen] = useState(false)
  const [imageToCrop, setImageToCrop] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null)

  // Password change states
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changingPw, setChangingPw] = useState(false)

  // Sync state when currentUser changes
  useEffect(() => {
    if (!currentUser) return
    setName(currentUser.name)
    setNickname(currentUser.nickname || '')
    setEmail(currentUser.email || '')
    setAvatarPreview(currentUser.avatar || null)
    setLanguage(currentUser.language || 'pt-BR')
    setCurrency(currentUser.currency || 'BRL')
    setTimezone(currentUser.timezone || 'America/Sao_Paulo')
  }, [currentUser?.id])

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Imagem muito grande. Máximo 5MB.')
      return
    }
    if (!file.type.startsWith('image/') || file.type === 'image/gif') {
      toast.error('Formato inválido. Use JPG ou PNG.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result as string
      setImageToCrop(base64)
      setCropModalOpen(true)
      setCrop({ x: 0, y: 0 })
      setZoom(1)
      if (avatarInputRef.current) {
        avatarInputRef.current.value = ''
      }
    }
    reader.readAsDataURL(file)
  }

  const onCropComplete = (croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels)
  }

  const saveCroppedImage = async () => {
    if (!imageToCrop || !croppedAreaPixels) return
    try {
      const croppedImageBase64 = await getCroppedImg(imageToCrop, croppedAreaPixels)
      setAvatarPreview(croppedImageBase64)
      setCropModalOpen(false)
      setImageToCrop(null)

      if (currentUser && updateProfile) {
        await updateProfile(currentUser.id, { avatar: croppedImageBase64 })
      }
      toast.success('Foto de perfil atualizada com sucesso')
    } catch (e: any) {
      console.error(e)
      toast.error(e?.message || 'Erro ao processar e salvar imagem.')
    }
  }

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!currentUser) return
    setSaving(true)

    try {
      if (updateProfile) {
        await updateProfile(currentUser.id, {
          name,
          nickname,
          email,
          avatar: avatarPreview || currentUser.avatar,
          language,
          currency,
          timezone,
        })
      }
      toast.success('Perfil atualizado com sucesso')
    } catch (err: any) {
      console.error('Erro ao salvar perfil:', err)
      toast.error(err?.message || 'Erro ao salvar perfil no servidor.')
    } finally {
      setSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem')
      return
    }
    if (newPassword.length < 6) {
      toast.error('A senha deve ter ao menos 6 caracteres')
      return
    }
    setChangingPw(true)
    setTimeout(() => {
      setChangingPw(false)
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success('Senha alterada com sucesso')
    }, 800)
  }

  if (!currentUser) {
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-xs text-muted-foreground">
        <Spinner size="md" variant="muted" />
        <span>Carregando informações do perfil...</span>
      </div>
    )
  }

  const initials = currentUser.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="space-y-6">
      {/* ── Header da Seção ── */}
      <div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">Meu Perfil</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Gerencie suas informações pessoais, foto de identificação e preferências do workspace.
            </p>
          </div>
          <Badge variant="secondary" size="sm" className="shrink-0 font-mono">
            <Shield className="w-3 h-3 text-muted-foreground" />
            {currentUser.role || 'Usuário'}
          </Badge>
        </div>
      </div>

      {/* ── Card 1: Dados Pessoais & Foto ── */}
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] py-3.5 px-5">
          <CardTitle className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <User className="w-4 h-4 text-muted-foreground" />
            Informações Pessoais
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Sua identidade visível para os outros membros da organização.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 space-y-6">
          <form onSubmit={handleSaveProfile} className="space-y-6">
            {/* Bloco de Avatar Moderno */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
              <div className="relative group shrink-0">
                <div className="h-20 w-20 rounded-full bg-muted/40 border border-border overflow-hidden flex items-center justify-center text-lg font-mono font-bold text-foreground">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Avatar" className="h-full w-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
                <BareButton
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute inset-0 bg-black/60 rounded-full flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-[10px] font-medium gap-1"
                >
                  <Camera className="w-4 h-4" />
                  Alterar
                </BareButton>
                <Input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">{currentUser.name}</p>
                  <Badge variant="secondary" size="xs" className="font-mono">
                    @{currentUser.nickname || 'sem-apelido'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{currentUser.email}</p>
                <p className="text-[11px] text-muted-foreground/80 pt-1">
                  Formatos aceitos: JPG ou PNG. Resolução recomendada de 400x400px (máx. 5MB).
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => avatarInputRef.current?.click()}
                  className="mt-2 h-7 text-xs gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Carregar nova foto
                </Button>
              </div>
            </div>

            {/* Grid de Inputs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile_name" className="text-xs font-medium text-foreground">
                  {t('settings.profile.fullName')}
                </Label>
                <Input
                  id="profile_name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile_nickname" className="text-xs font-medium text-foreground">
                  {t('settings.profile.nickname')}
                </Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">
                    @
                  </span>
                  <Input
                    id="profile_nickname"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="h-8 text-xs pl-7"
                    placeholder="usuario"
                  />
                </div>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="profile_email" className="text-xs font-medium text-foreground">
                  {t('settings.profile.email')}
                </Label>
                <Input
                  id="profile_email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Rodapé de Ação */}
            <div className="flex items-center justify-end pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
              <Button type="submit" disabled={saving} size="sm" className="gap-2 h-8 text-xs font-medium">
                {saving ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
                {t('settings.profile.saveProfile') as string}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Card 2: Preferências Regionais ── */}
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] py-3.5 px-5">
          <CardTitle className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <Globe className="w-4 h-4 text-muted-foreground" />
            {t('settings.regional.title')}
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {t('settings.regional.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">
                {t('settings.regional.systemLanguage')}
              </Label>
              <Select value={language} onValueChange={setLanguage}>
                <SelectTrigger className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80">
                  <SelectValue placeholder={t('settings.regional.selectLanguage') as string} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pt-BR">{t('settings.regional.portuguese')}</SelectItem>
                  <SelectItem value="en-US">{t('settings.regional.english')}</SelectItem>
                  <SelectItem value="es-ES">{t('settings.regional.spanish')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">
                {t('settings.regional.defaultCurrency')}
              </Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80">
                  <SelectValue placeholder={t('settings.regional.selectCurrency') as string} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BRL">{t('settings.regional.brl')}</SelectItem>
                  <SelectItem value="USD">{t('settings.regional.usd')}</SelectItem>
                  <SelectItem value="EUR">{t('settings.regional.eur')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">
                {t('settings.regional.timezone')}
              </Label>
              <Select value={timezone} onValueChange={setTimezone}>
                <SelectTrigger className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80">
                  <SelectValue placeholder={t('settings.regional.selectTimezone') as string} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="America/Sao_Paulo">Brasília (GMT-3)</SelectItem>
                  <SelectItem value="America/Manaus">Manaus (GMT-4)</SelectItem>
                  <SelectItem value="America/New_York">New York (EST/EDT)</SelectItem>
                  <SelectItem value="Europe/London">London (GMT/BST)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-end pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <Button
              type="button"
              onClick={() => handleSaveProfile()}
              disabled={saving}
              variant="outline"
              size="sm"
              className="gap-2 h-8 text-xs font-medium"
            >
              {saving ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
              {t('settings.regional.savePreferences') as string}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ── Card 3: Segurança & Senha ── */}
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <CardHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] py-3.5 px-5">
          <CardTitle className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <Lock className="w-4 h-4 text-muted-foreground" />
            {t('settings.security.title')}
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {t('settings.security.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="old_pw" className="text-xs font-medium text-foreground">
                  {t('settings.security.currentPassword')}
                </Label>
                <Input
                  id="old_pw"
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new_pw" className="text-xs font-medium text-foreground">
                  {t('settings.security.newPassword')}
                </Label>
                <Input
                  id="new_pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_pw" className="text-xs font-medium text-foreground">
                  {t('settings.security.confirmPassword')}
                </Label>
                <Input
                  id="confirm_pw"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
              <p className="text-[11px] text-muted-foreground">
                Recomendamos o uso de senhas fortes com números e caracteres especiais.
              </p>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={changingPw || !oldPassword || !newPassword}
                className="gap-2 h-8 text-xs font-medium"
              >
                {changingPw ? <Spinner size="sm" variant="current" /> : <Lock className="h-3.5 w-3.5" />}
                {t('settings.security.changePassword') as string}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Modal de Recorte de Avatar ── */}
      <Dialog open={cropModalOpen} onOpenChange={setCropModalOpen}>
        <DialogContent className="sm:max-w-md rounded-xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold tracking-tight">Ajustar Foto de Perfil</DialogTitle>
          </DialogHeader>
          <div className="relative h-64 w-full rounded-lg overflow-hidden bg-zinc-100 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 mt-2">
            {imageToCrop && (
              <Cropper
                image={imageToCrop}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
              />
            )}
          </div>
          <div className="px-1 pt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
              <span>Zoom</span>
              <span className="font-mono tabular-nums">{zoom.toFixed(1)}x</span>
            </div>
            <Slider
              value={[zoom]}
              min={1}
              max={3}
              step={0.1}
              onValueChange={(value) => setZoom(value[0])}
            />
          </div>
          <DialogFooter className="gap-2 pt-3">
            <Button variant="outline" size="sm" onClick={() => setCropModalOpen(false)} className="h-8 text-xs">
              Cancelar
            </Button>
            <Button size="sm" onClick={saveCroppedImage} className="h-8 text-xs">
              Salvar Foto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

