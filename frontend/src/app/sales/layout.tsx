import React from "react"

export default function SalesLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <div className="container mx-auto p-4 md:p-8 space-y-8 min-h-screen">
            {/* Page Content */}
            <main>
                {children}
            </main>
        </div>
    )
}
