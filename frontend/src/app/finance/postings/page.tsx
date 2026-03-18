"use client";

import { useState } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting, PostingType, PostingStatus } from "@/types/finance";
import { useSearchParams } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { startOfMonth, endOfMonth, format } from "date-fns";

function FinancePostingsPageContent() {
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [activeTab, setActiveTab] = useState("inbox");

    const searchParams = useSearchParams();

    // Filters state reactive to search params
    const defaultStartDate = format(startOfMonth(new Date()), "yyyy-MM-dd");
    const defaultEndDate = format(endOfMonth(new Date()), "yyyy-MM-dd");

    // Inbox fetches all data from the past up to the end of the current month
    const inboxFilters = {
        limit: 1000,
        end_date: defaultEndDate, // Avoid showing future recurrence beyond this month
    };

    // History fetches specifically paid items within the selected month range
    const historyFilters = {
        limit: 1000,
        status: "paid" as PostingStatus,
        start_date: searchParams.get("start_date") || defaultStartDate,
        end_date: searchParams.get("end_date") || defaultEndDate,
    };

    const { data: inboxData, isLoading: isLoadingInbox, error: errorInbox } = usePostings(inboxFilters);
    const { data: historyData, isLoading: isLoadingHistory, error: errorHistory } = usePostings(historyFilters);

    // Filter purely for pending and overdue on the inbox tab
    const pendingPostings = inboxData?.filter(p => p.status !== "paid") || [];
    const historyPostings = historyData || [];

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
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <div className="flex items-center justify-between mb-4">
                    <TabsList className="grid w-full max-w-md grid-cols-2">
                        <TabsTrigger value="inbox">
                            A Pagar / Receber
                            {pendingPostings.length > 0 && (
                                <span className="ml-2 py-0.5 px-2 bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 rounded-full text-xs font-semibold">
                                    {pendingPostings.length}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="history">Histórico (Pagos)</TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="inbox" className="mt-0">
                    {isLoadingInbox ? (
                        <div className="py-10 text-center text-muted-foreground">Carregando pendências...</div>
                    ) : errorInbox ? (
                        <div className="py-10 text-center text-red-500">Erro ao carregar lançamentos.</div>
                    ) : (
                        <PostingList
                            postings={pendingPostings}
                            onSelectPosting={handleSelectPosting}
                            onEditPosting={handleEditPosting}
                        />
                    )}
                </TabsContent>

                <TabsContent value="history" className="mt-0">
                    {isLoadingHistory ? (
                        <div className="py-10 text-center text-muted-foreground">Carregando histórico...</div>
                    ) : errorHistory ? (
                        <div className="py-10 text-center text-red-500">Erro ao carregar lançamentos.</div>
                    ) : (
                        <div className="space-y-4">
                            <div className="text-xs text-muted-foreground mb-4">
                                Exibindo lançamentos pagos entre {format(new Date(historyFilters.start_date), "dd/MM/yyyy")} e {format(new Date(historyFilters.end_date), "dd/MM/yyyy")}.
                            </div>
                            <PostingList
                                postings={historyPostings}
                                onSelectPosting={handleSelectPosting}
                                onEditPosting={handleEditPosting}
                            />
                        </div>
                    )}
                </TabsContent>
            </Tabs>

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

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
export default function FinancePostingsPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <FinancePostingsPageContent />
        </Suspense>
    );
}
