"use client"

import { Store, Filter, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

interface ChannelFilterMenuProps {
    channels: string[]
    selectedChannels: string[]
    onToggleChannel: (channel: string) => void
    onClearChannels: () => void
    /** Renderiza apenas o botão quadrado com o ícone de canais. */
    iconOnly?: boolean
    /** Permite aplicar a superfície translúcida do banner (.coastButton). */
    triggerClassName?: string
}

export function ChannelFilterMenu({ channels, selectedChannels, onToggleChannel, onClearChannels, iconOnly = false, triggerClassName }: ChannelFilterMenuProps) {
    const label = selectedChannels.length === 0
        ? <><span className="sm:hidden">Canais</span><span className="hidden sm:inline">Todos os canais</span></>
        : <span className="max-md:max-w-24 max-md:truncate">{selectedChannels.length === 1 ? selectedChannels[0] : `${selectedChannels.length} canais`}</span>

    const hasSelection = selectedChannels.length > 0

    const trigger = iconOnly ? (
        <Button
            type="button"
            variant="unstyled"
            size="unstyled"
            aria-label={hasSelection ? `Canais: ${selectedChannels.join(", ")}` : "Todos os canais"}
            title="Filtrar por canais"
            className={cn(
                "relative flex size-[33px] items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:text-foreground",
                hasSelection && "text-[var(--sales-accent-deep)]",
                triggerClassName,
            )}
        >
            <Store className="size-[15px]" aria-hidden="true" />
            {hasSelection && <span className="absolute right-[7px] top-[7px] size-1.5 rounded-full bg-[var(--sales-accent)]" aria-hidden="true" />}
        </Button>
    ) : (
        <Button
            variant="outline"
            size="sm"
            aria-label="Filtrar página por canais"
            className={cn(
                hasSelection && "border-violet-500/40 bg-violet-500/[0.06] text-violet-700 dark:border-violet-400/40 dark:bg-violet-400/10 dark:text-violet-200",
                triggerClassName,
            )}
        >
            <Store className="hidden md:block size-[15px]" aria-hidden="true" /><Filter className="md:hidden size-3.5" aria-hidden="true" />
            {label}
            <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
        </Button>
    )

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56 max-md:min-w-[min(18rem,calc(100vw-36px))] max-md:p-1.5">
                {channels.length === 0 ? <DropdownMenuItem disabled className="max-md:min-h-11">Nenhum canal disponível</DropdownMenuItem> : channels.map((channel) => (
                    <DropdownMenuCheckboxItem
                        key={channel}
                        checked={selectedChannels.some((selected) => selected.trim().toUpperCase() === channel.trim().toUpperCase())}
                        onCheckedChange={() => onToggleChannel(channel)}
                        onSelect={(event) => event.preventDefault()}
                        className="max-md:min-h-11 max-md:py-2.5 max-md:text-[13px]"
                    >{channel}</DropdownMenuCheckboxItem>
                ))}
                {selectedChannels.length > 0 && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={onClearChannels} className="max-md:min-h-11 max-md:text-[13px]">Limpar filtros de canais</DropdownMenuItem></>}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
