'use client'

import { useState, useRef, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { User, Lock, Camera, Save, Loader2 } from 'lucide-react'
import { useUserContext } from '@/context/UserContext'
import { toast } from 'sonner'

export function ProfileSettings() {
    const { currentUser, updateProfile } = useUserContext()
    const [name, setName] = useState(currentUser?.name || '')
    const [nickname, setNickname] = useState(currentUser?.nickname || '')
    const [email, setEmail] = useState(currentUser?.email || '')
    const [saving, setSaving] = useState(false)
    const [avatarPreview, setAvatarPreview] = useState<string | null>(currentUser?.avatar || null)
    const avatarInputRef = useRef<HTMLInputElement>(null)

    // Sync state when currentUser changes (e.g. after loading from localStorage)
    useEffect(() => {
        if (!currentUser) return;
        setName(currentUser.name)
        setNickname(currentUser.nickname || '')
        setEmail(currentUser.email || '')
        setAvatarPreview(currentUser.avatar || null)
    }, [currentUser])

    const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (file.size > 2 * 1024 * 1024) {
            toast.error('Imagem muito grande. Máximo 2MB.')
            return
        }
        if (!file.type.startsWith('image/') || file.type === 'image/gif') {
            toast.error('Formato inválido. Use JPG ou PNG.')
            return
        }
        const reader = new FileReader()
        reader.onload = () => {
            const base64 = reader.result as string
            setAvatarPreview(base64)
            // Auto-save avatar for better UX
            if (currentUser && (updateProfile as any)) {
                (updateProfile as any)(currentUser.id, { avatar: base64 })
            }
            toast.success('Foto atualizada')
        }
        reader.readAsDataURL(file)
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
                avatar: avatarPreview || currentUser.avatar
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

    if (!currentUser) return <div className="p-8 text-center text-slate-500 animate-pulse">Carregando perfil...</div>;

    return (
        <div className="space-y-6">
            {/* Dados Pessoais */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 font-bold">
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
                                <div className="h-20 w-20 rounded-full bg-slate-200 border-2 border-slate-100 overflow-hidden flex items-center justify-center text-xl font-bold text-slate-500">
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
                                    <p className="text-sm font-semibold text-slate-800">{currentUser.name}</p>
                                    <span className="text-[10px] font-bold bg-primary/10 text-primary px-1.5 py-0.5 rounded uppercase">{currentUser.role}</span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">@{currentUser.nickname}</p>
                                <p className="text-xs text-slate-400 mt-1">JPG ou PNG. Máximo 2MB.</p>
                            </div>
                        </div>

                        {/* Name + Nickname + Email */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label htmlFor="profile_name" className="text-slate-700 font-semibold">Nome Completo</Label>
                                <Input
                                    id="profile_name"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="bg-slate-50/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="profile_nickname" className="text-slate-700 font-semibold">Nickname (@)</Label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">@</span>
                                    <Input
                                        id="profile_nickname"
                                        value={nickname}
                                        onChange={(e) => setNickname(e.target.value)}
                                        className="bg-slate-50/50 pl-7"
                                        placeholder="seu_nome"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="profile_email" className="text-slate-700 font-semibold">Email</Label>
                                <Input
                                    id="profile_email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="bg-slate-50/50"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end pt-4 border-t">
                            <Button type="submit" disabled={saving} className="gap-2 px-8">
                                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Salvar Perfil
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            {/* Segurança */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 font-bold">
                        <Lock className="h-5 w-5 text-primary" />
                        Segurança
                    </CardTitle>
                    <CardDescription>
                        Altere sua senha de acesso.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleChangePassword} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="old_pw" className="text-slate-700 font-semibold">Senha Atual</Label>
                                <Input
                                    id="old_pw"
                                    type="password"
                                    value={oldPassword}
                                    onChange={(e) => setOldPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="bg-slate-50/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="new_pw" className="text-slate-700 font-semibold">Nova Senha</Label>
                                <Input
                                    id="new_pw"
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="bg-slate-50/50"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="confirm_pw" className="text-slate-700 font-semibold">Confirmar Nova Senha</Label>
                                <Input
                                    id="confirm_pw"
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="bg-slate-50/50"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end pt-4 border-t">
                            <Button type="submit" variant="outline" disabled={changingPw} className="gap-2">
                                {changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                                Alterar Senha
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}
