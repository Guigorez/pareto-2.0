"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting, PostingType, PostingStatus } from "@/types/finance";
import { useSearchParams } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { startOfMonth, endOfMonth, format, addMonths, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
    Tag, 
    ChevronDown, 
    ChevronLeft,
    ChevronRight,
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

    const [selectedMonth, setSelectedMonth] = useState(startOfMonth(new Date()));

    const monthStart = format(startOfMonth(selectedMonth), "yyyy-MM-dd");
    const monthEnd = format(endOfMonth(selectedMonth), "yyyy-MM-dd");

    const monthFilters = {
        limit: 1000,
        start_date: monthStart,
        end_date: monthEnd,
    };

    const { data: allData } = usePostings({ limit: 10000 });

    const availableMonths = useMemo(() => {
        const months = new Set<string>();
        if (allData) {
            allData.forEach((p) => {
                // p.due_date is formatted as yyyy-MM-dd
                months.add(startOfMonth(new Date(p.due_date + "T00:00:00")).getTime().toString());
            });
        }
        months.add(startOfMonth(selectedMonth).getTime().toString());
        return Array.from(months)
            .sort((a, b) => parseInt(a) - parseInt(b))
            .map((ts) => new Date(parseInt(ts)));
    }, [allData, selectedMonth]);

    const { data: monthData, isLoading, error } = usePostings(monthFilters);

    const monthlyPayables = monthData?.filter(p => p.type === "payable") || [];
    const monthlyReceivables = monthData?.filter(p => p.type === "receivable") || [];

    const pendingPayablesCount = monthlyPayables.filter(p => p.status !== "paid").length;
    const pendingReceivablesCount = monthlyReceivables.filter(p => p.status !== "paid").length;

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
                    <div className="flex items-center gap-4">
                        <TabsList variant="line" className="flex justify-start gap-6 border-b border-gray-200/60 pb-px w-auto h-auto">
                            <TabsTrigger value="inbox" className="px-1 pb-3 text-[14px] data-[state=active]:text-slate-900">
                                A Pagar
                                {pendingPayablesCount > 0 && (
                                    <span className="ml-2 py-0.5 px-2 bg-slate-100 text-slate-700 rounded-full text-[11px] font-mono font-semibold">
                                        {pendingPayablesCount}
                                    </span>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value="receivables" className="px-1 pb-3 text-[14px] data-[state=active]:text-green-600">
                                A Receber
                                {pendingReceivablesCount > 0 && (
                                    <span className="ml-2 py-0.5 px-2 bg-green-100 text-green-700 rounded-full text-[11px] font-mono font-semibold">
                                        {pendingReceivablesCount}
                                    </span>
                                )}
                            </TabsTrigger>
                        </TabsList>
                        
                        <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-md p-0.5">
                            <Select 
                                value={selectedMonth.getTime().toString()} 
                                onValueChange={(val) => setSelectedMonth(new Date(parseInt(val)))}
                            >
                                <SelectTrigger className="h-7 border-0 bg-transparent shadow-none hover:bg-gray-100 focus:ring-0 w-[140px] justify-center capitalize font-medium text-gray-700">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="max-h-[300px]">
                                    {availableMonths.map((date) => (
                                        <SelectItem key={date.getTime().toString()} value={date.getTime().toString()} className="capitalize">
                                            {format(date, "MMMM yyyy", { locale: ptBR })}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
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
                    {isLoading ? (
                        <div className="py-10 text-center text-muted-foreground">Carregando pendências...</div>
                    ) : error ? (
                        <div className="py-10 text-center text-red-500">Erro ao carregar lançamentos.</div>
                    ) : (
                        <PostingList
                            postings={monthlyPayables}
                            onSelectPosting={handleSelectPosting}
                            onEditPosting={handleEditPosting}
                            isLoading={isLoading}
                        />
                    )}
                </TabsContent>

                <TabsContent value="receivables" className="mt-0">
                    {isLoading ? (
                        <div className="py-10 text-center text-muted-foreground">Carregando recebimentos...</div>
                    ) : error ? (
                        <div className="py-10 text-center text-red-500">Erro ao carregar lançamentos.</div>
                    ) : (
                        <PostingList
                            postings={monthlyReceivables}
                            onSelectPosting={handleSelectPosting}
                            onEditPosting={handleEditPosting}
                            isLoading={isLoading}
                        />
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
