"use client";

import { useState } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting, PostingType, PostingStatus } from "@/types/finance";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";

export default function FinancePostingsPage() {
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    // Filters state (placeholder for now)
    const [filters, setFilters] = useState({
        offset: 0,
        limit: 50
    });

    const { data: postings, isLoading, error } = usePostings(filters);

    const handleSelectPosting = (posting: FinancialPosting) => {
        setSelectedPosting(posting);
        setIsDetailOpen(true);
    };

    return (
        <div className="p-8 space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Lançamentos</h1>
                    <p className="text-muted-foreground">
                        Gerencie suas contas a pagar e receber.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button onClick={() => setIsCreateOpen(true)}>
                        <Plus className="h-4 w-4 mr-2" />
                        Novo Lançamento
                    </Button>
                </div>
            </div>

            {/* Filters (Placeholder) - Could be added here */}

            {isLoading ? (
                <div className="py-10 text-center text-muted-foreground">Carregando lançamentos...</div>
            ) : error ? (
                <div className="py-10 text-center text-red-500">Erro ao carregar lançamentos.</div>
            ) : (
                <PostingList
                    postings={postings || []}
                    onSelectPosting={handleSelectPosting}
                />
            )}

            <PostingDetailModal
                posting={selectedPosting}
                open={isDetailOpen}
                onOpenChange={setIsDetailOpen}
            />

            <CreatePostingSheet
                open={isCreateOpen}
                onOpenChange={setIsCreateOpen}
            />
        </div>
    );
}
