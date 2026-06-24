"use client";

import { useState, useEffect, useRef } from "react";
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

    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
    const categoryDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isCategoryDropdownOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
                setIsCategoryDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isCategoryDropdownOpen]);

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
    const pendingPayables = inboxData?.filter(p => p.status !== "paid" && p.type === "payable") || [];
    const pendingReceivables = inboxData?.filter(p => p.status !== "paid" && p.type === "receivable") || [];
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
        <div className="min-h-screen bg-white text-gray-900 p-8 space-y-6 relative selection:bg-gray-100">
            
            <div className="relative z-10">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <div className="flex items-center justify-between mb-4">
                    <TabsList variant="line" className="flex justify-start gap-6 border-b border-gray-200/60 pb-px w-auto h-auto">
                        <TabsTrigger value="inbox" className="px-1 pb-3 text-[14px] data-[state=active]:text-slate-900">
                            A Pagar
                            {pendingPayables.length > 0 && (
                                <span className="ml-2 py-0.5 px-2 bg-slate-100 text-slate-700 rounded-full text-[11px] font-mono font-semibold">
                                    {pendingPayables.length}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="receivables" className="px-1 pb-3 text-[14px] data-[state=active]:text-green-600">
                            A Receber
                            {pendingReceivables.length > 0 && (
                                <span className="ml-2 py-0.5 px-2 bg-green-100 text-green-700 rounded-full text-[11px] font-mono font-semibold">
                                    {pendingReceivables.length}
                                </span>
                            )}
                        </TabsTrigger>
                        <TabsTrigger value="history" className="px-1 pb-3 text-[14px]">
                            Histórico
                        </TabsTrigger>
                    </TabsList>
                    
                    <div className="flex items-center gap-3">
                        <div ref={categoryDropdownRef} className="relative">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                                className="h-9 border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300 text-gray-700 gap-2 font-medium text-[13px] shadow-sm transition-all rounded-md"
                            >
                                <Tag className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Categorias</span>
                                <ChevronDown className={`h-3 w-3 opacity-50 transition-transform duration-200 ${isCategoryDropdownOpen ? "rotate-180" : ""}`} />
                            </Button>
                            
                            {isCategoryDropdownOpen && (
                                <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-gray-200 bg-white p-1 shadow-md animate-in fade-in-0 zoom-in-95">
                                    <button
                                        onClick={() => {
                                            setCategoryModalMode("create");
                                            setIsCategoryModalOpen(true);
                                            setIsCategoryDropdownOpen(false);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors text-left font-normal"
                                    >
                                        <Plus className="h-4 w-4 text-blue-500" />
                                        Adicionar
                                    </button>
                                    <button
                                        onClick={() => {
                                            setCategoryModalMode("list");
                                            setIsCategoryModalOpen(true);
                                            setIsCategoryDropdownOpen(false);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors text-left font-normal"
                                    >
                                        <Edit2 className="h-4 w-4 text-amber-500" />
                                        Editar
                                    </button>
                                    <button
                                        onClick={() => {
                                            setCategoryModalMode("list");
                                            setIsCategoryModalOpen(true);
                                            setIsCategoryDropdownOpen(false);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors text-left font-normal"
                                    >
                                        <Trash2 className="h-4 w-4 text-red-500" />
                                        Excluir
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="h-5 w-px bg-gray-200" />

                        <Button
                            variant="default"
                            size="sm"
                            onClick={() => {
                                setIsCreateOpen(true);
                                const params = new URLSearchParams(searchParams.toString());
                                params.set("create", "true");
                                router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
                            }}
                            className="h-9 bg-black hover:bg-gray-800 text-white gap-2 font-medium text-[13px] px-4 shadow-sm transition-all rounded-md"
                        >
                            <Plus className="h-3.5 w-3.5" />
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
                            postings={pendingPayables}
                            onSelectPosting={handleSelectPosting}
                            onEditPosting={handleEditPosting}
                            isLoading={isLoadingInbox}
                        />
                    )}
                </TabsContent>

                <TabsContent value="receivables" className="mt-0">
                    {isLoadingInbox ? (
                        <div className="py-10 text-center text-muted-foreground">Carregando recebimentos...</div>
                    ) : errorInbox ? (
                        <div className="py-10 text-center text-red-500">Erro ao carregar lançamentos.</div>
                    ) : (
                        <PostingList
                            postings={pendingReceivables}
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
        </div>
    );
}
