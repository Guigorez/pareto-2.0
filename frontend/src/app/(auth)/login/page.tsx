'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

export default function LoginPage() {
    const router = useRouter()

    useEffect(() => {
        // Redireciona imediatamente para a home pois a autenticação foi removida temporariamente
        router.push('/home')
    }, [router])

    return (
        <div className="flex flex-col items-center justify-center space-y-4 py-12">
            <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
            <p className="text-sm text-slate-500 font-medium animate-pulse">
                Redirecionando para o sistema...
            </p>
        </div>
    )
}
