'use client'

import React from 'react'
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from '@dnd-kit/core'
import {
    SortableContext,
    sortableKeyboardCoordinates,
    rectSortingStrategy,
    useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { WidgetConfig, WidgetId } from './types'
import { MyDayWidget } from './widgets/MyDayWidget'
import { SalesWidget } from './widgets/SalesWidget'
import { FinanceWidget } from './widgets/FinanceWidget'
import { PurchasesWidget } from './widgets/PurchasesWidget'
import { OperationsWidget } from './widgets/OperationsWidget'
import { ExecutiveWidget } from './widgets/ExecutiveWidget'

interface CockpitGridProps {
    widgets: WidgetConfig[]
    onReorder: (activeId: string, overId: string) => void
}

interface SortableWidgetCardProps {
    widget: WidgetConfig
}

function SortableWidgetCard({ widget }: SortableWidgetCardProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: widget.id })

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        zIndex: isDragging ? 50 : 1,
    }

    const dragHandleProps = {
        ...attributes,
        ...listeners,
    }

    const renderWidget = () => {
        switch (widget.id as WidgetId) {
            case 'my_day':
                return (
                    <MyDayWidget
                        size={widget.size}
                        isDraggable
                        dragHandleProps={dragHandleProps}
                    />
                )
            case 'sales_mtd':
                return (
                    <SalesWidget
                        size={widget.size}
                        isDraggable
                        dragHandleProps={dragHandleProps}
                    />
                )
            case 'finance_dre':
                return (
                    <FinanceWidget
                        size={widget.size}
                        isDraggable
                        dragHandleProps={dragHandleProps}
                    />
                )
            case 'purchase_rupture':
                return (
                    <PurchasesWidget
                        size={widget.size}
                        isDraggable
                        dragHandleProps={dragHandleProps}
                    />
                )
            case 'operations':
                return (
                    <OperationsWidget
                        size={widget.size}
                        isDraggable
                        dragHandleProps={dragHandleProps}
                    />
                )
            case 'executive':
                return (
                    <ExecutiveWidget
                        size={widget.size}
                        isDraggable
                        dragHandleProps={dragHandleProps}
                    />
                )
            default:
                return null
        }
    }

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={widget.size === 'full' ? 'col-span-1 md:col-span-2' : 'col-span-1'}
        >
            {renderWidget()}
        </div>
    )
}

export function CockpitGrid({ widgets, onReorder }: CockpitGridProps) {
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    )

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event
        if (over && active.id !== over.id) {
            onReorder(String(active.id), String(over.id))
        }
    }

    const itemIds = widgets.map((w) => w.id)

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
        >
            <SortableContext items={itemIds} strategy={rectSortingStrategy}>
                <div
                    data-testid="cockpit-grid-container"
                    className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5"
                >
                    {widgets.map((w) => (
                        <SortableWidgetCard key={w.id} widget={w} />
                    ))}
                </div>
            </SortableContext>
        </DndContext>
    )
}
