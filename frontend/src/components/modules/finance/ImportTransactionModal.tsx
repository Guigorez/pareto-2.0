"use client";

import React, { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Ship,
    UploadCloud,
    CheckCircle2,
    Landmark,
    FileCheck,
    DollarSign,
    Hash,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useCreatePosting, useCategories } from "@/hooks/use-finance";
import { useQuery } from "@tanstack/react-query";
import { getOperations, ImportOperation } from "@/api/purchase";
import { useUserContext } from "@/context/UserContext";
import api from "@/services/api";
import { formatCurrency, cn } from "@/lib/utils";
import type { BankAccount, Attachment } from "@/types/finance";

interface ImportTransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    accounts: BankAccount[];
    onUpdateAccounts: (newAccounts: BankAccount[]) => void;
    onSuccess?: () => void;
}

export function ImportTransactionModal({
    isOpen,
    onClose,
    accounts,
    onUpdateAccounts,
    onSuccess,
}: ImportTransactionModalProps) {
    const { activeCompanySlug } = useUserContext();
    const queryClient = useQueryClient();
    const { mutateAsync: createPosting, isPending: isSubmitting } = useCreatePosting();
    const { data: categories = [] } = useCategories();

    const { data: operations = [] } = useQuery({
        queryKey: ["import-operations", activeCompanySlug],
        queryFn: () => getOperations(),
        enabled: isOpen,
    });

    // Form state
    const [selectedAccountId, setSelectedAccountId] = useState<string>(
        accounts.length > 0 ? String(accounts[0].id) : ""
    );
    const [amountStr, setAmountStr] = useState<string>("");
    const [swiftCode, setSwiftCode] = useState<string>("");
    const [selectedOperationId, setSelectedOperationId] = useState<string>("none");
    const [beneficiary, setBeneficiary] = useState<string>("");
    const [operationDate, setOperationDate] = useState<string>(
        new Date().toISOString().slice(0, 10)
    );
    const [costType, setCostType] = useState<string>("adiantamento_30");
    const [notes, setNotes] = useState<string>("");

    // Attachments state
    const [comprovanteReais, setComprovanteReais] = useState<Attachment | null>(null);
    const [isUploadingReais, setIsUploadingReais] = useState(false);

    const [comprovanteSwift, setComprovanteSwift] = useState<Attachment | null>(null);
    const [isUploadingSwift, setIsUploadingSwift] = useState(false);

    const selectedAccount = accounts.find((a) => String(a.id) === selectedAccountId) || accounts[0];
    const amountNum = parseFloat(amountStr.replace(/\./g, "").replace(",", ".")) || 0;
    const projectedBalance = selectedAccount ? selectedAccount.balance - amountNum : 0;

    const handleUploadFile = async (
        e: React.ChangeEvent<HTMLInputElement>,
        type: "reais" | "swift"
    ) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const setUploading = type === "reais" ? setIsUploadingReais : setIsUploadingSwift;
        const setAttachment = type === "reais" ? setComprovanteReais : setComprovanteSwift;

        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);

            const res = await api.post<Attachment>("/finance/upload", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });

            setAttachment({
                name: file.name,
                url: res.data.url,
            });
            toast.success(
                type === "reais"
                    ? "Comprovante em reais anexado com sucesso!"
                    : "Documento SWIFT anexado com sucesso!"
            );
        } catch (err: unknown) {
            console.error("Upload error:", err);
            const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(
                detail || "Erro ao fazer upload do documento."
            );
        } finally {
            setUploading(false);
        }
    };

    const handleOperationSelect = (opId: string) => {
        setSelectedOperationId(opId);
        if (opId !== "none") {
            const op = operations.find((o: ImportOperation) => String(o.id) === opId);
            if (op) {
                if (!beneficiary) {
                    setBeneficiary(op.name ? `Importação ${op.name}` : `Importação #${opId}`);
                }
            }
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!selectedAccount) {
            toast.error("Selecione uma conta bancária para débito do caixa.");
            return;
        }

        if (amountNum <= 0) {
            toast.error("Informe o valor da transação em reais (deve ser maior que zero).");
            return;
        }

        if (!swiftCode.trim()) {
            toast.error("O código SWIFT é obrigatório para lançamentos de importação.");
            return;
        }

        if (!comprovanteReais) {
            toast.error("O comprovante com os valores em reais é obrigatório.");
            return;
        }

        try {
            // 1. Débito Direto no Caixa
            const updatedAccounts = accounts.map((acc) => {
                if (acc.id === selectedAccount.id) {
                    return {
                        ...acc,
                        balance: Number((acc.balance - amountNum).toFixed(2)),
                    };
                }
                return acc;
            });
            onUpdateAccounts(updatedAccounts);

            // 2. Registro no Livro Financeiro (FinancialPosting)
            const opObj = operations.find((o: ImportOperation) => String(o.id) === selectedOperationId);
            const opLabel = opObj ? (opObj.name || `Operação #${opObj.id}`) : "Geral / Avulso";

            const costLabels: Record<string, string> = {
                adiantamento_30: "Adiantamento Fabricação (30%)",
                saldo_70: "Saldo de Embarque / BL (70%)",
                frete: "Frete Marítimo / Logística Internacional",
                impostos: "Desembaraço Aduaneiro / Impostos",
                geral: "Remessa Internacional de Câmbio",
            };
            const phaseLabel = costLabels[costType] || "Importação";

            const title = `Importação [SWIFT ${swiftCode.trim()}] - ${beneficiary.trim() || phaseLabel}`;

            const fullObs = [
                `Lançamento de importação conectado diretamente ao caixa da tesouraria.`,
                `Código SWIFT: ${swiftCode.trim()}`,
                `Operação: ${opLabel}`,
                `Etapa: ${phaseLabel}`,
                `Débito efetuado em conta: ${selectedAccount.bankName} (${selectedAccount.accountNumber})`,
                notes.trim() ? `Observações: ${notes.trim()}` : null,
            ].filter(Boolean).join("\n");

            const attachmentsList: Attachment[] = [comprovanteReais];
            if (comprovanteSwift) {
                attachmentsList.push(comprovanteSwift);
            }

            // Achar categoria de Importação ou Fornecedor se existir
            const importCategory = categories.find((c) =>
                c.name.toLowerCase().includes("importaç") || c.name.toLowerCase().includes("fornecedor")
            );

            await createPosting({
                type: "payable",
                status: "paid",
                title,
                amount: amountNum,
                due_date: operationDate,
                payment_date: operationDate,
                payment_method: "transferencia",
                category_id: importCategory ? importCategory.id : undefined,
                dre_subcategory: "cogs",
                beneficiary: beneficiary.trim() || "Fornecedor Internacional",
                payment_bank: selectedAccount.bankName,
                payment_account: selectedAccount.accountNumber,
                observation: fullObs,
                attachments: attachmentsList,
            });

            toast.success(
                `Transação de ${formatCurrency(amountNum)} lançada com sucesso! Conectada ao caixa (${selectedAccount.bankName}).`
            );

            queryClient.invalidateQueries({ queryKey: ["postings"] });
            queryClient.invalidateQueries({ queryKey: ["finance-kpis"] });

            if (onSuccess) onSuccess();
            onClose();

            // Reset form
            setAmountStr("");
            setSwiftCode("");
            setBeneficiary("");
            setNotes("");
            setComprovanteReais(null);
            setComprovanteSwift(null);
        } catch (err: unknown) {
            console.error("Failed to launch import transaction:", err);
            const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(
                detail || "Erro ao registrar transação de importação."
            );
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                        <Ship className="size-4 text-indigo-500" />
                        <span>Lançamento de Importação & Câmbio</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Registra a transação de comércio exterior vinculada ao SWIFT e comprovante em reais, conectando e debitando diretamente da tesouraria.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4 py-2 text-xs">
                    {/* 1. Conexão ao Caixa: Seleção da Conta Bancária */}
                    <div className="card-surface-elevated p-3 rounded-xl bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
                        <div className="flex items-center justify-between">
                            <Label className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                                <Landmark className="size-3.5 text-indigo-500" />
                                <span>Conta bancária de saída (caixa)</span>
                            </Label>
                            <span className="text-[10px] text-muted-foreground">
                                Conexão Direta ao Caixa
                            </span>
                        </div>

                        <Select
                            value={selectedAccountId}
                            onValueChange={setSelectedAccountId}
                        >
                            <SelectTrigger className="h-9 text-xs bg-white dark:bg-[#131316]">
                                <SelectValue placeholder="Selecione a conta de saída" />
                            </SelectTrigger>
                            <SelectContent>
                                {accounts.map((acc) => (
                                    <SelectItem key={acc.id} value={String(acc.id)}>
                                        <div className="flex items-center justify-between gap-4 w-full">
                                            <span className="font-semibold">{acc.bankName}</span>
                                            <span className="text-muted-foreground font-mono tabular-nums">
                                                {formatCurrency(acc.balance)}
                                            </span>
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        {selectedAccount && (
                            <div className="flex justify-between items-center text-[11px] pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60 text-muted-foreground font-mono tabular-nums">
                                <span>Saldo atual: {formatCurrency(selectedAccount.balance)}</span>
                                <span className={cn(
                                    "font-semibold",
                                    projectedBalance < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                                )}>
                                    Pós-débito: {formatCurrency(projectedBalance)}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* 2. Grid de Valores & SWIFT (Campos Obrigatórios) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Valor em Reais (R$) */}
                        <div className="space-y-1.5">
                            <Label htmlFor="import-amount" className="text-xs font-semibold flex items-center gap-1">
                                <DollarSign className="size-3 text-emerald-500" />
                                <span>Valor em Reais (R$) <span className="text-rose-500">*</span></span>
                            </Label>
                            <Input
                                id="import-amount"
                                type="text"
                                placeholder="0,00"
                                value={amountStr}
                                onChange={(e) => setAmountStr(e.target.value)}
                                className="font-mono tabular-nums text-sm font-bold text-foreground h-9 bg-zinc-50/70 dark:bg-[#18181b]"
                                required
                            />
                            <p className="text-[10px] text-muted-foreground">
                                Valor exato liquidado no fechamento de câmbio / débito em conta.
                            </p>
                        </div>

                        {/* Código SWIFT */}
                        <div className="space-y-1.5">
                            <Label htmlFor="import-swift" className="text-xs font-semibold flex items-center gap-1">
                                <Hash className="size-3 text-indigo-500" />
                                <span>Código SWIFT / MT103 <span className="text-rose-500">*</span></span>
                            </Label>
                            <Input
                                id="import-swift"
                                type="text"
                                placeholder="Ex: BCOBBRSXXXX / MT103"
                                value={swiftCode}
                                onChange={(e) => setSwiftCode(e.target.value)}
                                className="font-mono text-xs uppercase h-9 bg-zinc-50/70 dark:bg-[#18181b]"
                                required
                            />
                            <p className="text-[10px] text-muted-foreground">
                                Identificador da transferência bancária internacional.
                            </p>
                        </div>
                    </div>

                    {/* 3. Operação, Beneficiário e Data */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Operação de Importação */}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">
                                Operação de Importação / Pedido
                            </Label>
                            <Select
                                value={selectedOperationId}
                                onValueChange={handleOperationSelect}
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="Selecione a operação" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Avulso / Sem vínculo específico</SelectItem>
                                    {operations.map((op: ImportOperation) => (
                                        <SelectItem key={op.id} value={String(op.id)}>
                                            {op.name || `Operação #${op.id}`} {op.status ? `(${op.status})` : ""}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Fornecedor / Beneficiário Internacional */}
                        <div className="space-y-1.5">
                            <Label htmlFor="import-beneficiary" className="text-xs font-semibold">
                                Beneficiário / Fornecedor Internacional
                            </Label>
                            <Input
                                id="import-beneficiary"
                                type="text"
                                placeholder="Nome da fábrica / exportador"
                                value={beneficiary}
                                onChange={(e) => setBeneficiary(e.target.value)}
                                className="text-xs h-9"
                            />
                        </div>
                    </div>

                    {/* 4. Etapa e Data */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">
                                Finalidade / Etapa do Custo
                            </Label>
                            <Select value={costType} onValueChange={setCostType}>
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="adiantamento_30">Adiantamento de Fabricação (30%)</SelectItem>
                                    <SelectItem value="saldo_70">Saldo de Embarque / BL (70%)</SelectItem>
                                    <SelectItem value="frete">Frete Internacional & Logística</SelectItem>
                                    <SelectItem value="impostos">Impostos & Desembaraço Aduaneiro</SelectItem>
                                    <SelectItem value="geral">Remessa Geral de Importação</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="import-date" className="text-xs font-semibold">
                                Data do Débito / Liquidação
                            </Label>
                            <Input
                                id="import-date"
                                type="date"
                                value={operationDate}
                                onChange={(e) => setOperationDate(e.target.value)}
                                className="text-xs h-9"
                                required
                            />
                        </div>
                    </div>

                    {/* 5. Seção de Documentos & Comprovantes OBRIGATÓRIOS */}
                    <div className="card-surface-elevated p-3 rounded-xl bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                                <FileCheck className="size-3.5 text-indigo-500" />
                                <span>Comprovantes & Documentação de Comércio Exterior</span>
                            </span>
                        </div>

                        {/* Comprovante em Reais (OBRIGATÓRIO) */}
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 space-y-1.5">
                            <div className="flex justify-between items-center">
                                <Label className="text-xs font-semibold text-foreground flex items-center gap-1">
                                    <span>Comprovante com Valores em Reais (BRL) <span className="text-rose-500">*</span></span>
                                </Label>
                                {comprovanteReais ? (
                                    <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                        <CheckCircle2 className="size-3" /> Anexado
                                    </span>
                                ) : (
                                    <span className="text-[10px] text-rose-500 font-medium">Obrigatório</span>
                                )}
                            </div>

                            {comprovanteReais ? (
                                <div className="flex items-center justify-between p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-xs">
                                    <span className="truncate max-w-[280px] font-mono text-emerald-700 dark:text-emerald-300">
                                        {comprovanteReais.name}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setComprovanteReais(null)}
                                        className="h-6 text-[10px] text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 px-2"
                                    >
                                        Remover
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <label className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800/60 text-xs cursor-pointer transition-colors w-full justify-center">
                                        {isUploadingReais ? (
                                            <Spinner size="xs" variant="primary" />
                                        ) : (
                                            <UploadCloud className="size-3.5 text-muted-foreground" />
                                        )}
                                        <span className="font-medium">
                                            {isUploadingReais ? "Enviando arquivo..." : "Selecionar Comprovante em Reais (PDF/Imagem)"}
                                        </span>
                                        <Input
                                            type="file"
                                            accept=".pdf,.png,.jpg,.jpeg"
                                            className="hidden"
                                            onChange={(e) => handleUploadFile(e, "reais")}
                                            disabled={isUploadingReais}
                                        />
                                    </label>
                                </div>
                            )}
                        </div>

                        {/* Comprovante / Mensagem SWIFT (Opcional/Complementar) */}
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 space-y-1.5">
                            <div className="flex justify-between items-center">
                                <Label className="text-xs font-semibold text-foreground">
                                    Extrato / Mensagem SWIFT MT103 (Documento Adicional)
                                </Label>
                                {comprovanteSwift && (
                                    <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                        <CheckCircle2 className="size-3" /> Anexado
                                    </span>
                                )}
                            </div>

                            {comprovanteSwift ? (
                                <div className="flex items-center justify-between p-2 rounded bg-indigo-500/10 border border-indigo-500/20 text-xs">
                                    <span className="truncate max-w-[280px] font-mono text-indigo-700 dark:text-indigo-300">
                                        {comprovanteSwift.name}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setComprovanteSwift(null)}
                                        className="h-6 text-[10px] text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 px-2"
                                    >
                                        Remover
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <label className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800/60 text-xs cursor-pointer transition-colors w-full justify-center">
                                        {isUploadingSwift ? (
                                            <Spinner size="xs" variant="primary" />
                                        ) : (
                                            <UploadCloud className="size-3.5 text-muted-foreground" />
                                        )}
                                        <span className="font-medium">
                                            {isUploadingSwift ? "Enviando arquivo..." : "Selecionar Documento SWIFT (PDF/Imagem)"}
                                        </span>
                                        <Input
                                            type="file"
                                            accept=".pdf,.png,.jpg,.jpeg"
                                            className="hidden"
                                            onChange={(e) => handleUploadFile(e, "swift")}
                                            disabled={isUploadingSwift}
                                        />
                                    </label>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Observações */}
                    <div className="space-y-1.5">
                        <Label htmlFor="import-notes" className="text-xs font-semibold">
                            Observações Internas
                        </Label>
                        <Textarea
                            id="import-notes"
                            rows={2}
                            placeholder="Informações adicionais do fechamento de câmbio, taxa PTAX, banco correspondente..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="text-xs"
                        />
                    </div>

                    <DialogFooter className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                            disabled={isSubmitting}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={isSubmitting || isUploadingReais || isUploadingSwift}
                            className="gap-1.5"
                        >
                            {isSubmitting ? (
                                <>
                                    <Spinner size="xs" variant="inverted" />
                                    <span>Conectando ao Caixa...</span>
                                </>
                            ) : (
                                <>
                                    <Ship className="size-3.5" />
                                    <span>Lançar & Debitar no Caixa</span>
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
