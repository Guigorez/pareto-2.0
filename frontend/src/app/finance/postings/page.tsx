"use client";

import { useState } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting, PostingType, PostingStatus } from "@/types/finance";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";

export default function FinancePostingsPage() {
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    const searchParams = useSearchParams();

    // Filters state reactive to search params
    const filters = {
        offset: 0,
        limit: 100,
        type: searchParams.get("type") as PostingType || undefined,
        status: searchParams.get("status") as PostingStatus || undefined,
        start_date: searchParams.get("start_date") || undefined,
        end_date: searchParams.get("end_date") || undefined,
    };

    const { data: postings, isLoading, error } = usePostings(filters);

    const isCreateOpenFromUrl = searchParams.get("create") === "true";

    const handleSelectPosting = (posting: FinancialPosting) => {
        setSelectedPosting(posting);
        setIsDetailOpen(true);
    };

    const handleCloseCreate = (open: boolean) => {
        setIsCreateOpen(open);
        if (!open) {
            const params = new URLSearchParams(searchParams.toString());
            params.delete("create");
            window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
        }
    };

    return (
        <div className="p-8 space-y-6">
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
                open={isCreateOpen || isCreateOpenFromUrl}
                onOpenChange={handleCloseCreate}
            />
        </div>
    );
}
