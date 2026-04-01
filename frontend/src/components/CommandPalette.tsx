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

import { useCommandPalette } from "@/providers/CommandPaletteProvider"

type SearchResult = {
    id: string
    type: "operation" | "container" | "task"
    title: string
    subtitle: string
    url: string
}

export function CommandPalette() {
    const { isOpen, setOpen, toggle } = useCommandPalette()
    const [mounted, setMounted] = React.useState(false)
    const [query, setQuery] = React.useState("")
    const [results, setResults] = React.useState<SearchResult[]>([])
    const [loading, setLoading] = React.useState(false)

    const router = useRouter()

    React.useEffect(() => {
        setMounted(true)
    }, [])

    React.useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                toggle()
            }
        }

        document.addEventListener("keydown", down)
        return () => document.removeEventListener("keydown", down)
    }, [toggle])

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
    }, [setOpen])

    const operations = results.filter(r => r.type === "operation")
    const containers = results.filter(r => r.type === "container")
    const tasks = results.filter(r => r.type === "task")

    if (!mounted) {
        return null
    }

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogHeader className="sr-only">
                <DialogTitle>Busca Universal</DialogTitle>
                <DialogDescription>Pesquise por operações, contêineres e tarefas</DialogDescription>
            </DialogHeader>
            <DialogContent
                className="overflow-hidden p-0 max-w-2xl bg-white/98 dark:bg-slate-900 shadow-2xl border-slate-200 dark:border-slate-800 sm:rounded-xl ring-1 ring-black/5"
                showCloseButton={false}
            >
                <Command
                    shouldFilter={false}
                    className="[&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.1em] [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:mb-2"
                >
                    <CommandInput
                        placeholder="Pesquise por importações, contêineres ou tarefas..."
                        value={query}
                        onValueChange={setQuery}
                        className="h-14 text-base placeholder:text-slate-400 font-medium text-slate-800 dark:text-slate-100 border-none"
                    />

                    <CommandList className="max-h-[450px] overflow-y-auto p-2">
                        <CommandEmpty className="py-10 text-center">
                            {loading ? (
                                <div className="flex flex-col items-center gap-3">
                                    <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
                                    <p className="text-sm text-slate-400">Consultando base de dados...</p>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-3">
                                    <div className="h-12 w-12 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center">
                                        <Search className="h-5 w-5 text-slate-300" />
                                    </div>
                                    <p className="text-sm font-medium text-slate-500">Nenhum resultado para "{query}"</p>
                                </div>
                            )}
                        </CommandEmpty>

                        {!query && (
                            <CommandGroup heading="Atalhos do Sistema" className="mb-4">
                                <CommandItem
                                    onSelect={() => runCommand(() => router.push('/purchases'))}
                                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                >
                                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                        <LayoutDashboard className="h-4 w-4 text-blue-500" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Exportação e Compras</span>
                                        <span className="text-[11px] text-slate-400">Gerenciador principal de importações</span>
                                    </div>
                                </CommandItem>

                                <CommandItem
                                    onSelect={() => runCommand(() => router.push('/settings'))}
                                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                >
                                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                        <Settings className="h-4 w-4 text-slate-500" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Configurações</span>
                                        <span className="text-[11px] text-slate-400">Preferências e contas do Pareto</span>
                                    </div>
                                    <CommandShortcut className="ml-auto text-[10px] text-slate-400 font-mono border px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-800">⌘S</CommandShortcut>
                                </CommandItem>
                            </CommandGroup>
                        )}

                        {operations.length > 0 && (
                            <CommandGroup heading="Operações Ativas" className="mb-4">
                                {operations.map(op => (
                                    <CommandItem
                                        key={op.id}
                                        value={op.id}
                                        onSelect={() => runCommand(() => router.push(op.url))}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                    >
                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50/50 dark:bg-blue-900/20 text-blue-600">
                                            <Search className="h-4 w-4" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{op.title}</span>
                                            <span className="text-[11px] text-blue-500/80 font-medium lowercase italic">{op.subtitle}</span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {containers.length > 0 && (
                            <CommandGroup heading="Logística e Contêineres" className="mb-4">
                                {containers.map(ct => (
                                    <CommandItem
                                        key={ct.id}
                                        value={ct.id}
                                        onSelect={() => runCommand(() => router.push(ct.url))}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                    >
                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50/50 dark:bg-emerald-900/20 text-emerald-600">
                                            <Container className="h-4 w-4" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{ct.title}</span>
                                            <span className="text-[11px] text-emerald-600/80 font-medium">Equipamento de Carga</span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}

                        {tasks.length > 0 && (
                            <CommandGroup heading="Minhas Tarefas" className="mb-4">
                                {tasks.map(tk => (
                                    <CommandItem
                                        key={tk.id}
                                        value={tk.id}
                                        onSelect={() => runCommand(() => router.push(tk.url))}
                                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                    >
                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50/50 dark:bg-amber-900/20 text-amber-600">
                                            <ListTodo className="h-4 w-4" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{tk.title}</span>
                                            <span className="text-[11px] text-amber-600/80 font-medium">Status: {tk.subtitle}</span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}
                    </CommandList>

                    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1.5">
                                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-slate-800 border rounded shadow-sm text-slate-500">↵</kbd>
                                <span className="text-[10px] uppercase font-bold tracking-tight text-slate-400">Selecionar</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-slate-800 border rounded shadow-sm text-slate-500">↑↓</kbd>
                                <span className="text-[10px] uppercase font-bold tracking-tight text-slate-400">Navegar</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-slate-800 border rounded shadow-sm text-slate-500">ESC</kbd>
                                <span className="text-[10px] uppercase font-bold tracking-tight text-slate-400">Fechar</span>
                            </div>
                        </div>
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Pareto Intelligence</span>
                    </div>
                </Command>
            </DialogContent>
        </Dialog>
    )
}
