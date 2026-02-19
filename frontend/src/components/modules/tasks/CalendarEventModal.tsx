'use client'

import { useState, useEffect } from 'react'
import { CalendarEvent } from './types'
import { addMinutes } from 'date-fns'
import { X, Calendar, Clock, Type, FileText, Repeat, MoreHorizontal, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogClose,
} from "@/components/ui/dialog"
import { cn } from '@/lib/utils'

interface CalendarEventModalProps {
    isOpen: boolean
    onClose: () => void
    onSave: (event: CalendarEvent) => void
    initialDate?: Date
    event?: CalendarEvent
    onDelete?: (eventId: string) => void
    readOnly?: boolean
}

export function CalendarEventModal({
    isOpen,
    onClose,
    onSave,
    initialDate,
    event,
    onDelete,
    readOnly = false
}: CalendarEventModalProps) {
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const [type, setType] = useState<CalendarEvent['type']>('meeting')
    const [startDate, setStartDate] = useState('')
    const [startTime, setStartTime] = useState('')
    const [endDate, setEndDate] = useState('')
    const [endTime, setEndTime] = useState('')
    const [recurrence, setRecurrence] = useState<string>('none')
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)

    const formatLocalDate = (date: Date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    const formatLocalTime = (date: Date) => {
        const hours = String(date.getHours()).padStart(2, '0')
        const minutes = String(date.getMinutes()).padStart(2, '0')
        return `${hours}:${minutes}`
    }

    const toDateTime = (date: string, time: string) => {
        return new Date(`${date}T${time}:00`)
    }

    useEffect(() => {
        if (event) {
            setTitle(event.title)
            setDescription(event.description || '')
            setType(event.type)
            const start = new Date(event.startDate)
            const end = new Date(event.endDate)
            setStartDate(formatLocalDate(start))
            setStartTime(formatLocalTime(start))
            setEndDate(formatLocalDate(end))
            setEndTime(formatLocalTime(end))
            setRecurrence(event.recurrence || 'none')
        } else if (initialDate) {
            const dateStr = formatLocalDate(initialDate)
            const timeStr = formatLocalTime(initialDate)
            setStartDate(dateStr)
            setStartTime(timeStr)
            setEndDate(dateStr)
            // Default to 1 hour later
            const endDateTime = addMinutes(initialDate, 60)
            setEndTime(formatLocalTime(endDateTime))
            setRecurrence('none')
        }
    }, [event, initialDate])

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()

        if (!title.trim() || !startDate || !startTime || !endDate || !endTime) return

        let startDateTime = toDateTime(startDate, startTime)
        let endDateTime = toDateTime(endDate, endTime)

        if (endDateTime <= startDateTime) {
            setEndDate(formatLocalDate(addMinutes(startDateTime, 60)))
            setEndTime(formatLocalTime(addMinutes(startDateTime, 60)))
            endDateTime = addMinutes(startDateTime, 60)
        }

        const newEvent: CalendarEvent = {
            id: event?.id || `event-${Date.now()}`,
            title: title.trim(),
            description: description.trim() || undefined,
            type,
            startDate: `${formatLocalDate(startDateTime)}T${formatLocalTime(startDateTime)}:00`,
            endDate: `${formatLocalDate(endDateTime)}T${formatLocalTime(endDateTime)}:00`,
            recurrence: recurrence !== 'none' ? recurrence : undefined
        }

        onSave(newEvent)
        resetForm()
        onClose()
    }

    const resetForm = () => {
        setTitle('')
        setDescription('')
        setType('meeting')
        setStartDate('')
        setStartTime('')
        setEndDate('')
        setEndTime('')
        setRecurrence('none')
    }

    const typeOptions: { value: CalendarEvent['type']; label: string; color: string }[] = [
        { value: 'meeting', label: 'Reunião', color: 'bg-blue-100 text-blue-700 border-blue-200' },
        { value: 'reminder', label: 'Lembrete', color: 'bg-purple-100 text-purple-700 border-purple-200' },
        { value: 'other', label: 'Outro', color: 'bg-slate-100 text-slate-700 border-slate-200' }
    ]

    return (
        <>
            <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader className="border-b pb-4 mb-4">
                        <DialogTitle className="text-lg font-semibold">
                            {event ? 'Editar Evento' : 'Novo Evento'}
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            {event ? 'Edite os detalhes do evento.' : 'Preencha os campos para criar um novo evento no calendário.'}
                        </DialogDescription>
                        {event && !readOnly && (
                            <div className="absolute top-4 right-12">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500 outline-none">
                                            <MoreHorizontal className="h-5 w-5" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" sideOffset={5} className="w-48">
                                        <DropdownMenuItem
                                            onClick={() => setIsDeleteDialogOpen(true)}
                                            className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/10 cursor-pointer flex items-center w-full"
                                        >
                                            <Trash2 className="h-4 w-4 mr-2" />
                                            Excluir Evento
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                        )}
                    </DialogHeader>

                    {/* Form */}
                    <form id="calendar-event-form" onSubmit={handleSubmit} className="space-y-4">
                        {/* Title */}
                        <div>
                            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                <Type className="h-4 w-4" />
                                Título
                            </label>
                            <Input
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Nome do evento..."
                                className="w-full"
                                autoFocus={!readOnly}
                                disabled={readOnly}
                            />
                        </div>

                        {/* Type */}
                        <div>
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">
                                Tipo
                            </label>
                            <div className="flex gap-2">
                                {typeOptions.map(opt => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => !readOnly && setType(opt.value)}
                                        disabled={readOnly}
                                        className={cn(
                                            "px-3 py-1.5 text-xs font-medium rounded-full border transition-all",
                                            type === opt.value
                                                ? opt.color
                                                : "bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:border-slate-300",
                                            readOnly && "opacity-70 cursor-not-allowed hover:border-slate-200"
                                        )}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Date/Time */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    <Calendar className="h-4 w-4" />
                                    Início
                                </label>
                                <div className="space-y-2">
                                    <Input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        className="w-full"
                                        disabled={readOnly}
                                    />
                                    <Input
                                        type="time"
                                        value={startTime}
                                        onChange={(e) => setStartTime(e.target.value)}
                                        className="w-full"
                                        disabled={readOnly}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                    <Clock className="h-4 w-4" />
                                    Fim
                                </label>
                                <div className="space-y-2">
                                    <Input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        className="w-full"
                                        disabled={readOnly}
                                    />
                                    <Input
                                        type="time"
                                        value={endTime}
                                        onChange={(e) => setEndTime(e.target.value)}
                                        className="w-full"
                                        disabled={readOnly}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Recurrence */}
                        <div>
                            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                <Repeat className="h-4 w-4" />
                                Recorrência
                            </label>
                            <Select value={recurrence} onValueChange={setRecurrence} disabled={readOnly}>
                                <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Selecione a recorrência" />
                                </SelectTrigger>
                                <SelectContent position="popper" sideOffset={5} align="start" className="w-[var(--radix-select-trigger-width)]">
                                    <SelectItem value="none">Não se repete</SelectItem>
                                    <SelectItem value="daily">Diariamente</SelectItem>
                                    <SelectItem value="weekly">Semanalmente</SelectItem>
                                    <SelectItem value="monthly">Mensalmente</SelectItem>
                                    <SelectItem value="yearly">Anualmente</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Description */}
                        <div>
                            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                                <FileText className="h-4 w-4" />
                                Descrição (opcional)
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Detalhes do evento..."
                                className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none disabled:opacity-50 disabled:cursor-not-allowed"
                                rows={3}
                                disabled={readOnly}
                            />
                        </div>
                    </form>

                    <DialogFooter className="mt-6">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            {readOnly ? 'Fechar' : 'Cancelar'}
                        </Button>
                        {!readOnly && (
                            <Button type="submit" form="calendar-event-form" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold">
                                {event ? 'Salvar' : 'Criar Evento'}
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Excluir Evento</DialogTitle>
                        <DialogDescription>
                            Tem certeza que deseja remover este evento?
                            Esta ação não pode ser desfeita.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline">Cancelar</Button>
                        </DialogClose>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                if (event && onDelete) {
                                    onDelete(event.id)
                                    setIsDeleteDialogOpen(false)
                                    onClose()
                                }
                            }}
                        >
                            Excluir
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
