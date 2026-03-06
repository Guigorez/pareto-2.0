"use client";

import { useState } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting, PostingType, PostingStatus } from "@/types/finance";
import { useSearchParams } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";

import { startOfMonth, endOfMonth, format } from "date-fns";

export default function FinancePostingsPage() {
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);

    const searchParams = useSearchParams();

    // Filters state reactive to search params
    const defaultStartDate = format(startOfMonth(new Date()), "yyyy-MM-dd");
    const defaultEndDate = format(endOfMonth(new Date()), "yyyy-MM-dd");

    const filters = {
        offset: 0,
        limit: 500,
        type: searchParams.get("type") as PostingType || undefined,
        status: searchParams.get("status") as PostingStatus || undefined,
        start_date: searchParams.get("start_date") || defaultStartDate,
        end_date: searchParams.get("end_date") || defaultEndDate,
    };

    const { data: postings, isLoading, error } = usePostings(filters);

    const isCreateOpenFromUrl = searchParams.get("create") === "true";

    const handleSelectPosting = (posting: FinancialPosting) => {
        setSelectedPosting(posting);
        setIsDetailOpen(true);
    };

    const handleEditPosting = (posting: FinancialPosting) => {
        setEditPosting(posting);
        setIsEditOpen(true);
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
                    onEditPosting={handleEditPosting}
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

            <CreatePostingSheet
                open={isEditOpen}
                onOpenChange={(open) => {
                    setIsEditOpen(open);
                    if (!open) setEditPosting(null);
                }}
                editPosting={editPosting}
            />
        </div>
    );
}
