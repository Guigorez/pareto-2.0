'use client'

import { Subtask } from './types'
import { GripVertical, Trash2, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { memo } from 'react'

interface TaskSubtaskItemProps {
    subtask: Subtask
    onToggle: (id: string) => void
    onDelete: (id: string) => void
}

/**
 * TaskSubtaskItem
 * A premium card-styled checklist item for the Kanban Task Modal.
 * Includes a drag handle, custom checkbox, title, and sub-description.
 */
export const TaskSubtaskItem = memo(function TaskSubtaskItem({
    subtask,
    onToggle,
    onDelete
}: TaskSubtaskItemProps) {
    return (
        <div className={cn(
            "flex gap-4 p-4 border border-slate-200 dark:border-slate-700 rounded-2xl group hover:border-slate-300 dark:hover:border-slate-600 transition-colors",
            "bg-white dark:bg-gray-800",
            subtask.completed && "opacity-80"
        )}>
            {/* Drag Handle */}
            <div className="flex flex-col gap-1 items-center mt-1 text-slate-300 dark:text-slate-600">
                <GripVertical className="h-4 w-4" />
            </div>

            <div className="flex-1">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        {/* Checkmark (Circular) */}
                        <button
                            onClick={() => onToggle(subtask.id)}
                            className={cn(
                                "w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center bg-white dark:bg-slate-800 transition-colors",
                                subtask.completed && "bg-emerald-500 border-emerald-500"
                            )}
                        >
                            {subtask.completed && <Check className="h-3 w-3 text-white" />}
                        </button>
                        <span
                            className={cn(
                                "text-sm font-semibold cursor-pointer select-none",
                                subtask.completed ? "text-slate-400 line-through" : "text-slate-900 dark:text-white"
                            )}
                            onClick={() => onToggle(subtask.id)}
                        >
                            {subtask.title}
                        </span>
                    </div>

                    {/* Delete Action */}
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onDelete(subtask.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 transition-all"
                        title="Excluir item"
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                </div>

                {subtask.description && (
                    <div className="mt-3 ml-8 p-4 bg-slate-50/80 dark:bg-slate-900/40 rounded-xl text-slate-500 dark:text-slate-400 text-xs">
                        Note: {subtask.description}
                    </div>
                )}
            </div>
        </div>
    )
})
