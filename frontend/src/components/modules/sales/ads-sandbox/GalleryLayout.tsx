'use client'

import { TableMaster } from './tables/TableMaster'

export function GalleryLayout() {
    return (
        <div className="w-full">
            <div className="rounded-[24px] bg-[#0a0a0a] border border-white/[0.08] shadow-2xl p-2">
                <div className="overflow-hidden rounded-[18px] bg-[#000000]">
                    <TableMaster />
                </div>
            </div>
        </div>
    )
}
