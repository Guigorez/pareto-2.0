"use client"

import { SlidersHorizontal, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

interface ChannelFilterMenuProps {
    channels: string[]
    selectedChannels: string[]
    onToggleChannel: (channel: string) => void
    onClearChannels: () => void
}

export function ChannelFilterMenu({ channels, selectedChannels, onToggleChannel, onClearChannels }: ChannelFilterMenuProps) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Filtrar página por canais">
                    <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                    {selectedChannels.length === 0 ? "Todos os canais" : selectedChannels.length === 1 ? selectedChannels[0] : `${selectedChannels.length} canais`}
                    <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56">
                {channels.length === 0 ? <DropdownMenuItem disabled>Nenhum canal disponível</DropdownMenuItem> : channels.map((channel) => (
                    <DropdownMenuCheckboxItem
                        key={channel}
                        checked={selectedChannels.some((selected) => selected.trim().toUpperCase() === channel.trim().toUpperCase())}
                        onCheckedChange={() => onToggleChannel(channel)}
                        onSelect={(event) => event.preventDefault()}
                    >{channel}</DropdownMenuCheckboxItem>
                ))}
                {selectedChannels.length > 0 && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={onClearChannels}>Limpar filtros de canais</DropdownMenuItem></>}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
