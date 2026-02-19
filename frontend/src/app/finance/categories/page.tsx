"use client";

import { CategoryList } from "@/components/modules/finance/CategoryList";

export default function FinanceCategoriesPage() {
    return (
        <div className="p-8 space-y-6 max-w-[1600px] mx-auto">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold tracking-tight">Categorias Financeiras</h1>
                <p className="text-muted-foreground text-sm">Estruture seu plano de contas através de categorias.</p>
            </div>

            <CategoryList />
        </div>
    );
}
