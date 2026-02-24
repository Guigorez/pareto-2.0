'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, Loader2, ArrowRight, Lock, Mail } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

export default function LoginPage() {
    const router = useRouter()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const handleSignIn = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError(null)

        const { data, error: authError } = await authClient.signIn.email({
            email,
            password,
            callbackURL: '/home'
        })

        if (authError) {
            setError(authError.message || 'Erro ao realizar login. Verifique suas credenciais.')
            toast.error(authError.message || 'Erro de autenticação.', {
                description: 'Verifique suas credenciais e tente novamente.'
            })
            setLoading(false)
        } else {
            // Redirect handled by callbackURL, but just in case
            router.push('/home')
        }
    }

    return (
        <div className="space-y-6">
            <div className="space-y-2 text-center">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Bem-vindo de volta</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    Acesse sua conta para gerenciar operações
                </p>
            </div>

            {error && (
                <Alert variant="destructive" className="bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-900/20 text-red-600 dark:text-red-400">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs font-medium">{error}</AlertDescription>
                </Alert>
            )}

            <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="email" className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">Email Corporativo</Label>
                        <div className="relative group">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
                            <Input
                                id="email"
                                type="email"
                                placeholder="nome@animoshop.com.br"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                className="pl-10 h-12 bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 focus:ring-2 focus:ring-primary/20 transition-all rounded-xl"
                            />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="password" className="text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">Senha</Label>
                            <button
                                type="button"
                                className="text-xs font-semibold text-primary hover:underline underline-offset-4"
                                onClick={() => toast.info('Recuperação de Senha', {
                                    description: 'Entre em contato com o administrador de TI para resetar suas credenciais.',
                                })}
                            >
                                Esqueceu a senha?
                            </button>
                        </div>
                        <div className="relative group">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
                            <Input
                                id="password"
                                type="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                className="pl-10 h-12 bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 focus:ring-2 focus:ring-primary/20 transition-all rounded-xl"
                            />
                        </div>
                    </div>
                </div>

                <Button
                    type="submit"
                    disabled={loading}
                    className={cn(
                        "w-full h-12 text-sm font-bold bg-[#1e2952] hover:bg-[#2a3a75] text-white rounded-xl transition-all shadow-lg shadow-blue-900/20 active:scale-95",
                        loading && "opacity-80"
                    )}
                >
                    {loading ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                        <>
                            Acessar Sistema
                            <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                        </>
                    )}
                </Button>
            </form>

            <div className="relative">
                <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-slate-100 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-white dark:bg-slate-900 px-2 text-slate-400 font-bold">Acesso Restrito</span>
                </div>
            </div>

            <p className="text-center text-[11px] leading-relaxed text-slate-400 font-medium px-4">
                Ao continuar, você concorda com as políticas de segurança e monitoramento da rede corporativa ParetoERP.
            </p>
        </div>
    )
}
