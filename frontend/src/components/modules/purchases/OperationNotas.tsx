import React from 'react';
import { OperationNotesSidebar } from './OperationNotesSidebar';

interface OperationNotasProps {
    operationId: number;
    className?: string;
}

export function OperationNotas({ operationId, className }: OperationNotasProps) {
    return (
        <div className={className || "w-full min-h-[600px] h-[calc(100vh-260px)]"}>
            <OperationNotesSidebar operationId={operationId} className="h-full" />
        </div>
    );
}
