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
import { 
    Tag, 
    ChevronDown, 
    Plus, 
    Edit2, 
    Trash2 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CategoryManagementModal } from "@/components/modules/finance/CategoryManagementModal";
import { useRouter } from "next/navigation";

export default function FinancePostingsPage() {
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [activeTab, setActiveTab] = useState("inbox");
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [categoryModalMode, setCategoryModalMode] = useState<"list" | "create">("list");
    const router = useRouter();

    const searchParams = useSearchParams();

    // Filters state reactive to search params
    const defaultStartDate = format(startOfMonth(new Date()), "yyyy-MM-dd");
    const defaultEndDate = format(endOfMonth(new Date()), "yyyy-MM-dd");

    // Inbox fetches all data from the past up to the end of the current month
    const inboxFilters = {
        limit: 1000,
        end_date: defaultEndDate, // Avoid showing future recurrence beyond this month
    };

    // History fetches specifically paid items within the selected range
    const historyFilters = {
        limit: 1000,
        status: "paid" as PostingStatus,
        start_date: searchParams.get("start_date") || "2025-01-01",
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
                            A Pagar
                            {pendingPostings.length > 0 && (
                                <span className="ml-2 py-0.5 px-2 bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 rounded-full text-xs font-semibold">
                                    {pendingPostings.length}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="history">Histórico (Pagos)</TabsTrigger>
                    </TabsList>
                    
                    <div className="flex items-center gap-3">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-10 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2"
                                >
                                    <Tag className="h-4 w-4" />
                                    <span className="hidden sm:inline">Categorias</span>
                                    <ChevronDown className="h-3 w-3 opacity-50 font-bold" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem
                                    onClick={() => {
                                        setCategoryModalMode("create");
                                        setIsCategoryModalOpen(true);
                                    }}
                                    className="gap-2 cursor-pointer"
                                >
                                    <Plus className="h-4 w-4 text-blue-500" />
                                    Adicionar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => {
                                        setCategoryModalMode("list");
                                        setIsCategoryModalOpen(true);
                                    }}
                                    className="gap-2 cursor-pointer"
                                >
                                    <Edit2 className="h-4 w-4 text-amber-500" />
                                    Editar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => {
                                        setCategoryModalMode("list");
                                        setIsCategoryModalOpen(true);
                                    }}
                                    className="gap-2 cursor-pointer"
                                >
                                    <Trash2 className="h-4 w-4 text-red-500" />
                                    Excluir
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

                        <Button
                            variant="default"
                            size="sm"
                            onClick={() => {
                                setIsCreateOpen(true);
                                const params = new URLSearchParams(searchParams.toString());
                                params.set("create", "true");
                                router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
                            }}
                            className="h-10 bg-[#1e2952] hover:bg-slate-800 text-white gap-2 font-bold px-4"
                        >
                            <Plus className="h-4 w-4" />
                            <span className="hidden sm:inline">Novo Lançamento</span>
                            <span className="sm:hidden">Novo</span>
                        </Button>
                    </div>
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
                            isLoading={isLoadingInbox}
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
                                isLoading={isLoadingHistory}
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

            <CategoryManagementModal
                isOpen={isCategoryModalOpen}
                onOpenChange={setIsCategoryModalOpen}
                initialMode={categoryModalMode}
            />
        </div>
    );
}
