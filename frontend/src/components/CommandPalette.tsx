"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
    Search,
    Settings,
    Container,
    LayoutDashboard,
    ListTodo,
    Loader2
} from "lucide-react"

import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
    CommandShortcut,
} from "@/components/ui/command"

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription
} from "@/components/ui/dialog"

import axios from "axios"

type SearchResult = {
    id: string
    type: "operation" | "container" | "task"
    title: string
    subtitle: string
    url: string
}

export function CommandPalette() {
    const [open, setOpen] = React.useState(false)
    const [query, setQuery] = React.useState("")
    const [results, setResults] = React.useState<SearchResult[]>([])
    const [loading, setLoading] = React.useState(false)

    const router = useRouter()

    React.useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                setOpen((open) => !open)
            }
        }

        document.addEventListener("keydown", down)
        return () => document.removeEventListener("keydown", down)
    }, [])

    React.useEffect(() => {
        if (!query || query.length < 2) {
            setResults([])
            return
        }

        const timer = setTimeout(async () => {
            setLoading(true)
            try {
                const res = await axios.get<{ results: SearchResult[] }>(`http://localhost:8000/api/v1/search?q=${encodeURIComponent(query)}`)
                setResults(res.data.results)
            } catch (err) {
                console.error("Search failed:", err)
            } finally {
                setLoading(false)
            }
        }, 300)

        return () => clearTimeout(timer)
    }, [query])

    const runCommand = React.useCallback((command: () => unknown) => {
        setOpen(false)
        command()
    }, [])

    const operations = results.filter(r => r.type === "operation")
    const containers = results.filter(r => r.type === "container")
    const tasks = results.filter(r => r.type === "task")

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogHeader className="sr-only">
                <DialogTitle>Módulo de Busca</DialogTitle>
                <DialogDescription>Acesse rapidamente qualquer módulo</DialogDescription>
            </DialogHeader>
            <DialogContent className="overflow-hidden p-0 max-w-2xl bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border-2 border-slate-100/50" showCloseButton={false}>
                <Command
                    shouldFilter={false}
                    className="[&_[cmdk-group-heading]]:text-slate-500 [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-item]]:py-3 [&_[cmdk-item]]:px-4 [&_[cmdk-item]]:rounded-lg"
                >
                    <CommandInput
                        placeholder="Faça uma busca universal universal de importações, contêineres e tarefas..."
                        value={query}
                        onValueChange={setQuery}
                        className="h-14 text-lg border-b border-slate-100 bg-transparent placeholder:text-slate-400 font-medium"
                    />
                    <CommandList className="max-h-[60vh] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-200">
                        <CommandEmpty className="py-12">
                            {loading ? (
                                <div className="flex flex-col items-center justify-center space-y-4">
                                    <div className="h-10 w-10 bg-slate-50 flex items-center justify-center rounded-full border border-slate-100">
                                        <Loader2 className="h-5 w-5 animate-spin text-slate-700" />
                                    </div>
                                    <span className="text-slate-500 font-medium text-sm">Vasculhando base de dados...</span>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center space-y-2">
                                    <Search className="h-8 w-8 text-slate-300" />
                                    <span className="text-slate-500 font-medium">Nenhum resultado encontrado.</span>
                                </div>
                            )}
                        </CommandEmpty>

                        {!query && (
                            <CommandGroup heading="Acesso Rápido" className="p-2">
                                <CommandItem
                                    onSelect={() => runCommand(() => router.push('/purchases'))}
                                    className="hover:bg-slate-50 aria-selected:bg-slate-50 cursor-pointer"
                                >
                                    <LayoutDashboard className="mr-3 h-5 w-5 text-indigo-500" />
                                    <span className="font-semibold text-slate-800">Módulo de Compras (Purchases)</span>
                                </CommandItem>
                                <CommandItem
                                    onSelect={() => runCommand(() => router.push('/settings'))}
                                    className="hover:bg-slate-50 aria-selected:bg-slate-50 cursor-pointer"
                                >
                                    <Settings className="mr-3 h-5 w-5 text-slate-500" />
                                    <span className="font-semibold text-slate-800">Configurações do Sistema</span>
                                    <CommandShortcut className="bg-slate-100 px-2 py-0.5 rounded text-slate-500 border border-slate-200 shadow-sm">⌘S</CommandShortcut>
                                </CommandItem>
                            </CommandGroup>
                        )}

                        {operations.length > 0 && (
                            <CommandGroup heading="Operações de Importação" className="p-2 border-t border-slate-100">
                                {operations.map(op => (
                                    <CommandItem
                                        key={op.id}
                                        value={op.id}
                                        onSelect={() => runCommand(() => router.push(op.url))}
                                        className="hover:bg-slate-50 aria-selected:bg-slate-50 cursor-pointer grid grid-cols-[auto_1fr] items-center gap-3"
                                    >
                                        <div className="h-8 w-8 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
                                            <Search className="h-4 w-4 text-blue-600" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-slate-800">{op.title}</span>
                                            <span className="text-xs font-medium text-blue-500">{op.subtitle}</span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {containers.length > 0 && (
                            <CommandGroup heading="Contêineres" className="p-2 border-t border-slate-100">
                                {containers.map(ct => (
                                    <CommandItem
                                        key={ct.id}
                                        value={ct.id}
                                        onSelect={() => runCommand(() => router.push(ct.url))}
                                        className="hover:bg-slate-50 aria-selected:bg-slate-50 cursor-pointer grid grid-cols-[auto_1fr] items-center gap-3"
                                    >
                                        <div className="h-8 w-8 rounded-full bg-emerald-50 flex items-center justify-center border border-emerald-100">
                                            <Container className="h-4 w-4 text-emerald-600" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-slate-800">{ct.title}</span>
                                            <span className="text-xs font-medium text-emerald-500">{ct.subtitle}</span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {tasks.length > 0 && (
                            <CommandGroup heading="Tarefas (Kanban)" className="p-2 border-t border-slate-100">
                                {tasks.map(tk => (
                                    <CommandItem
                                        key={tk.id}
                                        value={tk.id}
                                        onSelect={() => runCommand(() => router.push(tk.url))}
                                        className="hover:bg-slate-50 aria-selected:bg-slate-50 cursor-pointer grid grid-cols-[auto_1fr] items-center gap-3"
                                    >
                                        <div className="h-8 w-8 rounded-full bg-amber-50 flex items-center justify-center border border-amber-100">
                                            <ListTodo className="h-4 w-4 text-amber-600" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-slate-800">{tk.title}</span>
                                            <span className="text-xs font-medium text-amber-500">{tk.subtitle}</span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}
                    </CommandList>
                </Command>
            </DialogContent>
        </Dialog>
    )
}
