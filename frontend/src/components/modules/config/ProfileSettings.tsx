'use client'

import { useState, useRef, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { User, Lock, Camera, Save, Loader2, Globe } from 'lucide-react'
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

    // Sync state when currentUser changes (e.g. after loading from localStorage)
    useEffect(() => {
        if (!currentUser) return;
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
            // Clear the input so selecting the same file again works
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

            if (currentUser && (updateProfile as any)) {
                (updateProfile as any)(currentUser.id, { avatar: croppedImageBase64 })
            }
            toast.success('Foto atualizada')
        } catch (e) {
            console.error(e)
            toast.error('Erro ao processar imagem.')
        }
    }

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!currentUser) return;
        setSaving(true)

        // Update global context
        if (updateProfile as any) {
            (updateProfile as any)(currentUser.id, {
                name,
                nickname,
                email,
                avatar: avatarPreview || currentUser.avatar,
                language,
                currency,
                timezone
            })
        }

        setTimeout(() => {
            setSaving(false)
            toast.success('Perfil atualizado com sucesso')
        }, 800)
    }

    const [oldPassword, setOldPassword] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [changingPw, setChangingPw] = useState(false)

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

    if (!currentUser) return <div className="p-8 text-center text-slate-500 dark:text-white/50 animate-pulse">Carregando perfil...</div>;

    return (
        <div className="space-y-6">
            {/* Dados Pessoais */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <User className="h-5 w-5 text-primary" />
                        Dados Pessoais
                    </CardTitle>
                    <CardDescription>
                        Suas informações de perfil e foto.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSaveProfile} className="space-y-6">
                        {/* Avatar */}
                        <div className="flex items-center gap-6">
                            <div className="relative group">
                                <div className="h-20 w-20 rounded-full bg-slate-100 dark:bg-white/[0.08] border-2 border-slate-200 dark:border-white/[0.04] overflow-hidden flex items-center justify-center text-xl font-bold text-slate-500 dark:text-white/50">
                                    {avatarPreview ? (
                                        <img src={avatarPreview} alt="Avatar" className="h-full w-full object-cover" />
                                    ) : (
                                        currentUser.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => avatarInputRef.current?.click()}
                                    className="absolute bottom-0 right-0 h-7 w-7 bg-primary text-white rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform cursor-pointer"
                                >
                                    <Camera className="h-3.5 w-3.5" />
                                </button>
                                <input
                                    ref={avatarInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png"
                                    className="hidden"
                                    onChange={handleAvatarUpload}
                                />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <p className="text-sm font-semibold text-slate-800 dark:text-[#ededed]">{currentUser.name}</p>
                                    <span className="text-[10px] font-bold bg-primary/10 text-primary px-1.5 py-0.5 rounded uppercase">{currentUser.role}</span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-white/50 mt-0.5">@{currentUser.nickname}</p>
                                <p className="text-xs text-slate-400 dark:text-white/40 mt-1">JPG ou PNG. Máximo 5MB.</p>
                            </div>
                        </div>

                        {/* Name + Nickname + Email */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="profile_name" className="text-slate-700 font-semibold">{t("settings.profile.fullName")}</Label>
                                <Input
                                    id="profile_name"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="profile_nickname" className="text-slate-700 font-semibold">{t("settings.profile.nickname")}</Label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">@</span>
                                    <Input
                                        id="profile_nickname"
                                        value={nickname}
                                        onChange={(e) => setNickname(e.target.value)}
                                        className="bg-slate-50 dark:bg-[#0a0a0a]/50 pl-7"
                                        placeholder={t("settings.profile.nicknamePlaceholder") as string}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="profile_email" className="text-slate-700 font-semibold">{t("settings.profile.email")}</Label>
                                <Input
                                    id="profile_email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end pt-4 border-t">
                            <Button type="submit" disabled={saving} className="gap-2 px-8">
                                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                {t("settings.profile.saveProfile") as string}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Preferências Regionais */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <Globe className="h-5 w-5 text-primary" />
                        {t("settings.regional.title")}
                    </CardTitle>
                    <CardDescription>{t("settings.regional.description")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <Label className="text-slate-700 font-semibold">{t("settings.regional.systemLanguage")}</Label>
                            <Select value={language} onValueChange={setLanguage}>
                                <SelectTrigger className="bg-slate-50 border-slate-200">
                                    <SelectValue placeholder={t("settings.regional.selectLanguage") as string} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="pt-BR">{t("settings.regional.portuguese")}</SelectItem>
                                    <SelectItem value="en-US">{t("settings.regional.english")}</SelectItem>
                                    <SelectItem value="es-ES">{t("settings.regional.spanish")}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-slate-700 font-semibold">{t("settings.regional.defaultCurrency")}</Label>
                            <Select value={currency} onValueChange={setCurrency}>
                                <SelectTrigger className="bg-slate-50 border-slate-200">
                                    <SelectValue placeholder={t("settings.regional.selectCurrency") as string} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="BRL">{t("settings.regional.brl")}</SelectItem>
                                    <SelectItem value="USD">{t("settings.regional.usd")}</SelectItem>
                                    <SelectItem value="EUR">{t("settings.regional.eur")}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-slate-700 font-semibold">{t("settings.regional.timezone")}</Label>
                            <Select value={timezone} onValueChange={setTimezone}>
                                <SelectTrigger className="bg-slate-50 border-slate-200">
                                    <SelectValue placeholder={t("settings.regional.selectTimezone") as string} />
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
                    <div className="flex justify-end pt-4 border-t">
                        <Button type="button" onClick={handleSaveProfile} disabled={saving} className="gap-2 px-8">
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            {t("settings.regional.savePreferences") as string}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Segurança */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <Lock className="h-5 w-5 text-primary" />
                        {t("settings.security.title")}
                    </CardTitle>
                    <CardDescription>{t("settings.security.description")}</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleChangePassword} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="old_pw" className="text-slate-700 font-semibold">{t("settings.security.currentPassword")}</Label>
                                <Input
                                    id="old_pw"
                                    type="password"
                                    value={oldPassword}
                                    onChange={(e) => setOldPassword(e.target.value)}
                                    placeholder={t("settings.security.placeholder") as string}
                                    className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="new_pw" className="text-slate-700 font-semibold">{t("settings.security.newPassword")}</Label>
                                <Input
                                    id="new_pw"
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder={t("settings.security.placeholder") as string}
                                    className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="confirm_pw" className="text-slate-700 font-semibold">{t("settings.security.confirmPassword")}</Label>
                                <Input
                                    id="confirm_pw"
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder={t("settings.security.placeholder") as string}
                                    className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end pt-4 border-t">
                            <Button type="submit" variant="outline" disabled={changingPw} className="gap-2">
                                {changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                                {t("settings.security.changePassword") as string}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <Dialog open={cropModalOpen} onOpenChange={setCropModalOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Ajustar Foto de Perfil</DialogTitle>
                    </DialogHeader>
                    <div className="relative h-64 w-full rounded-md overflow-hidden bg-slate-900">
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
                    <div className="px-2 pt-2">
                        <Label className="text-xs mb-2 block text-slate-500">Zoom</Label>
                        <Slider
                            value={[zoom]}
                            min={1}
                            max={3}
                            step={0.1}
                            onValueChange={(value) => setZoom(value[0])}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCropModalOpen(false)}>Cancelar</Button>
                        <Button onClick={saveCroppedImage}>Salvar Foto</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
