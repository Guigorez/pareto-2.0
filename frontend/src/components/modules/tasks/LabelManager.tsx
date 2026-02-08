'use client'

import { useState } from 'react'
import { Tag, Plus, Pencil, Trash2, X, Check } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface LabelItem {
    id: string;
    name: string;
    color: string;
}

const DEFAULT_COLORS = [
    'bg-red-500',
    'bg-orange-500',
    'bg-yellow-500',
    'bg-green-500',
    'bg-teal-500',
    'bg-blue-500',
    'bg-indigo-500',
    'bg-purple-500',
    'bg-pink-500',
    'bg-gray-500',
]

interface LabelManagerProps {
    labels?: LabelItem[];
    onLabelsChange?: (labels: LabelItem[]) => void;
}

export function LabelManager({ labels: initialLabels, onLabelsChange }: LabelManagerProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [labels, setLabels] = useState<LabelItem[]>(initialLabels || [
        { id: '1', name: 'Design', color: 'bg-purple-500' },
        { id: '2', name: 'Desenvolvimento', color: 'bg-blue-500' },
        { id: '3', name: 'Bug', color: 'bg-red-500' },
        { id: '4', name: 'Feature', color: 'bg-green-500' },
        { id: '5', name: 'Urgente', color: 'bg-orange-500' },
    ])
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editingName, setEditingName] = useState('')
    const [editingColor, setEditingColor] = useState('')
    const [isCreating, setIsCreating] = useState(false)
    const [newName, setNewName] = useState('')
    const [newColor, setNewColor] = useState(DEFAULT_COLORS[0])

    const handleUpdateLabels = (newLabels: LabelItem[]) => {
        setLabels(newLabels)
        onLabelsChange?.(newLabels)
    }

    const handleStartEdit = (label: LabelItem) => {
        setEditingId(label.id)
        setEditingName(label.name)
        setEditingColor(label.color)
        setIsCreating(false)
    }

    const handleSaveEdit = () => {
        if (!editingName.trim()) return
        const newLabels = labels.map(l =>
            l.id === editingId ? { ...l, name: editingName.trim(), color: editingColor } : l
        )
        handleUpdateLabels(newLabels)
        setEditingId(null)
    }

    const handleDelete = (id: string) => {
        if (confirm('Tem certeza que deseja remover esta etiqueta?')) {
            handleUpdateLabels(labels.filter(l => l.id !== id))
        }
    }

    const handleStartCreate = () => {
        setIsCreating(true)
        setEditingId(null)
        setNewName('')
        setNewColor(DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)])
    }

    const handleCreate = () => {
        if (!newName.trim()) return
        const newLabel: LabelItem = {
            id: `label_${Date.now()}`,
            name: newName.trim(),
            color: newColor,
        }
        handleUpdateLabels([...labels, newLabel])
        setIsCreating(false)
        setNewName('')
    }

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-2">
                    <Tag className="h-4 w-4" />
                    Etiquetas
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-0" align="start">
                <div className="p-3 border-b">
                    <h4 className="font-semibold text-sm">Gerenciar Etiquetas</h4>
                    <p className="text-xs text-gray-500 mt-1">Crie, edite ou remova etiquetas</p>
                </div>

                <div className="max-h-[300px] overflow-y-auto p-2">
                    {labels.map(label => (
                        <div key={label.id}>
                            {editingId === label.id ? (
                                // Modo de edição
                                <div className="p-2 bg-gray-50 rounded-lg mb-2">
                                    <Input
                                        value={editingName}
                                        onChange={(e) => setEditingName(e.target.value)}
                                        className="h-8 text-sm mb-2"
                                        placeholder="Nome da etiqueta"
                                        autoFocus
                                    />
                                    <div className="flex flex-wrap gap-1 mb-2">
                                        {DEFAULT_COLORS.map(color => (
                                            <button
                                                key={color}
                                                onClick={() => setEditingColor(color)}
                                                className={`w-6 h-6 rounded ${color} ${editingColor === color ? 'ring-2 ring-offset-1 ring-gray-400' : ''}`}
                                            />
                                        ))}
                                    </div>
                                    <div className="flex gap-1">
                                        <Button size="sm" className="h-7 flex-1" onClick={handleSaveEdit}>
                                            <Check className="h-3.5 w-3.5 mr-1" />
                                            Salvar
                                        </Button>
                                        <Button size="sm" variant="ghost" className="h-7" onClick={() => setEditingId(null)}>
                                            <X className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                // Modo de visualização
                                <div className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded-lg group">
                                    <div className={`w-full h-8 ${label.color} rounded flex items-center px-3`}>
                                        <span className="text-white text-sm font-medium truncate">{label.name}</span>
                                    </div>
                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                            onClick={() => handleStartEdit(label)}
                                            className="p-1.5 hover:bg-gray-200 rounded transition-colors"
                                        >
                                            <Pencil className="h-3.5 w-3.5 text-gray-500" />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(label.id)}
                                            className="p-1.5 hover:bg-red-100 rounded transition-colors"
                                        >
                                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}

                    {/* Formulário de criação */}
                    {isCreating && (
                        <div className="p-2 bg-blue-50 rounded-lg mt-2">
                            <Input
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                className="h-8 text-sm mb-2"
                                placeholder="Nome da nova etiqueta"
                                autoFocus
                            />
                            <div className="flex flex-wrap gap-1 mb-2">
                                {DEFAULT_COLORS.map(color => (
                                    <button
                                        key={color}
                                        onClick={() => setNewColor(color)}
                                        className={`w-6 h-6 rounded ${color} ${newColor === color ? 'ring-2 ring-offset-1 ring-blue-400' : ''}`}
                                    />
                                ))}
                            </div>
                            <div className="flex gap-1">
                                <Button size="sm" className="h-7 flex-1" onClick={handleCreate}>
                                    <Check className="h-3.5 w-3.5 mr-1" />
                                    Criar
                                </Button>
                                <Button size="sm" variant="ghost" className="h-7" onClick={() => setIsCreating(false)}>
                                    <X className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Botão de adicionar */}
                {!isCreating && (
                    <div className="p-2 border-t">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="w-full h-8 justify-start gap-2 text-gray-600"
                            onClick={handleStartCreate}
                        >
                            <Plus className="h-4 w-4" />
                            Criar nova etiqueta
                        </Button>
                    </div>
                )}
            </PopoverContent>
        </Popover>
    )
}
