'use client'

import { TableConsole } from './tables/TableConsole'

export function TerminalLayout() {
    return (
        <div className="font-mono text-[#ededed] selection:bg-[#0070f3] selection:text-white">
            <div className="overflow-hidden">
                <TableConsole />
            </div>
        </div>
    )
}
