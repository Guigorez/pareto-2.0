'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, Loader2, ArrowRight, Mail, CheckCircle2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

export default function LoginPage() {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const handleMicrosoftSignIn = async () => {
        setLoading(true)
        setError(null)

        try {
            await authClient.signIn.social({
                provider: "microsoft",
                callbackURL: "/home"
            }, {
                onError: (ctx) => {
                    setError(ctx.error.message || 'Erro ao conectar com a Microsoft.')
                    toast.error('Erro de autenticação.', {
                        description: ctx.error.message || 'Verifique se você possui permissão e tente novamente.'
                    })
                    setLoading(false)
                },
                onSuccess: () => {
                    // O redirecionamento é automático
                }
            })
        } catch (err) {
            console.error(err)
            setError('Um erro inesperado ocorreu.')
            setLoading(false)
        }
    }

    return (
        <div className="space-y-6">
            <div className="space-y-2 text-center">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Bem-vindo ao Pareto 2.0</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    Acesse sua conta corporativa para continuar
                </p>
            </div>

            {error && (
                <Alert variant="destructive" className="bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-900/20 text-red-600 dark:text-red-400">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs font-medium">{error}</AlertDescription>
                </Alert>
            )}

            <div className="space-y-4">
                <Button
                    onClick={handleMicrosoftSignIn}
                    disabled={loading}
                    className={cn(
                        "w-full h-14 text-base font-bold bg-[#1e2952] hover:bg-[#2a3a75] text-white rounded-2xl transition-all shadow-xl shadow-blue-900/20 active:scale-95 flex items-center justify-center gap-3",
                        loading && "opacity-80"
                    )}
                >
                    {loading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                        <>
                            <svg className="h-5 w-5" viewBox="0 0 23 23" xmlns="http://www.w3.org/2000/svg">
                                <path fill="#f3f3f3" d="M0 0h11v11H0z"/><path fill="#f3f3f3" d="M12 0h11v11H12z"/><path fill="#f3f3f3" d="M0 12h11v11H0z"/><path fill="#f3f3f3" d="M12 12h11v11H12z"/>
                            </svg>
                            Entrar com Microsoft
                        </>
                    )}
                </Button>
            </div>

            <div className="relative">
                <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-slate-100 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-white dark:bg-slate-900 px-2 text-slate-400 font-bold">Acesso Restrito</span>
                </div>
            </div>

            <p className="text-center text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 font-medium px-4">
                Sistema exclusivo para colaboradores <span className="text-slate-900 dark:text-slate-200">@animoshop.com.br</span>.
                Ao continuar, você concorda com as políticas de segurança e monitoramento da rede corporativa ParetoERP.
            </p>
        </div>
    )
}
