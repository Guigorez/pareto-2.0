"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState } from "react";
import {
  useDRESubcategories,
  useCreateDRESubcategory,
  useUpdateDRESubcategory,
  useDeleteDRESubcategory,
} from "@/hooks/use-dre";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TagBadge } from "@/components/ui/tag-badge";
import { DRESubcategoryDefinition } from "@/types/dre";
import { Plus, Trash2, Edit2, Layers } from "lucide-react";

interface DRESubcategoriesManagerProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  isInline?: boolean;
}

export function DRESubcategoriesManager({
  open = true,
  onOpenChange,
  isInline = false,
}: DRESubcategoriesManagerProps) {
  const { data: subcategories, isLoading } = useDRESubcategories();
  const createMutation = useCreateDRESubcategory();
  const updateMutation = useUpdateDRESubcategory();
  const deleteMutation = useDeleteDRESubcategory();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DRESubcategoryDefinition | null>(null);
  const [formCode, setFormCode] = useState("");
  const [formLabel, setFormLabel] = useState("");
  const [formBlock, setFormBlock] = useState("fixed");
  const [formSortOrder, setFormSortOrder] = useState("10");

  const blockLabels: Record<string, string> = {
    cogs: "2. Custo dos Produtos (CMV)",
    variable: "3. Despesas Variáveis",
    fixed: "4. Despesas Fixas Operacionais",
    financial: "5. Resultado Financeiro",
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormCode("");
    setFormLabel("");
    setFormBlock("fixed");
    setFormSortOrder("10");
    setIsFormOpen(true);
  };

  const handleOpenEdit = (item: DRESubcategoryDefinition) => {
    setEditingItem(item);
    setFormCode(item.code);
    setFormLabel(item.label);
    setFormBlock(item.block);
    setFormSortOrder(String(item.sort_order));
    setIsFormOpen(true);
  };

  const handleSave = async () => {
    if (!formLabel.trim()) return;

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({
          id: editingItem.id,
          payload: {
            label: formLabel.trim(),
            block: formBlock,
            sort_order: parseInt(formSortOrder, 10) || 10,
          },
        });
      } else {
        const code =
          formCode.trim() ||
          formLabel
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9_]/g, "_");

        await createMutation.mutateAsync({
          code,
          label: formLabel.trim(),
          block: formBlock,
          sort_order: parseInt(formSortOrder, 10) || 10,
          is_active: true,
        });
      }
      setIsFormOpen(false);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      alert(e?.response?.data?.detail || e?.message || "Erro ao salvar subcategoria.");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Deseja realmente remover esta subcategoria do DRE?")) return;
    try {
      await deleteMutation.mutateAsync(id);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      alert(e?.response?.data?.detail || e?.message || "Erro ao remover subcategoria.");
    }
  };

  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-500" />
            Plano de Contas & Subcategorias do DRE
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Parametrize como os lançamentos do Contas a Pagar/Receber são consolidados em cada bloco contábil.
          </p>
        </div>

        <Button
          size="sm"
          onClick={handleOpenCreate}
          className="text-xs h-8 gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nova Subcategoria</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-xs text-muted-foreground">
          Carregando subcategorias...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <Table className="w-full text-xs text-left border-collapse">
            <TableHeader>
              <TableRow className="bg-zinc-50/70 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <TableHead className="py-2.5 px-3 font-medium">Nome / Rótulo</TableHead>
                <TableHead className="py-2.5 px-3 font-medium">Código Interno</TableHead>
                <TableHead className="py-2.5 px-3 font-medium">Bloco do DRE</TableHead>
                <TableHead className="py-2.5 px-3 font-medium text-center">Ordem</TableHead>
                <TableHead className="py-2.5 px-3 font-medium text-center">Status</TableHead>
                <TableHead className="py-2.5 px-3 font-medium text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
              {(subcategories || []).map((item) => (
                <TableRow key={item.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                  <TableCell className="py-2 px-3 font-medium text-foreground">{item.label}</TableCell>
                  <TableCell className="py-2 px-3 font-mono text-[11px] text-muted-foreground">
                    {item.code}
                  </TableCell>
                  <TableCell className="py-2 px-3">
                    <TagBadge color="#3b82f6" className="font-normal text-[10px]">
                      {blockLabels[item.block] || item.block}
                    </TagBadge>
                  </TableCell>
                  <TableCell className="py-2 px-3 text-center font-mono tabular-nums text-muted-foreground">
                    {item.sort_order}
                  </TableCell>
                  <TableCell className="py-2 px-3 text-center">
                    <TagBadge color={item.is_active ? "#10b981" : "#71717a"} className="text-[10px]">
                      {item.is_active ? "Ativo" : "Inativo"}
                    </TagBadge>
                  </TableCell>
                  <TableCell className="py-2 px-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => handleOpenEdit(item)}
                      >
                        <Edit2 className="w-3 h-3 text-muted-foreground" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-rose-500 hover:text-rose-600"
                        onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Sub-dialog para criar/editar subcategoria */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="max-w-sm bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {editingItem ? "Editar Subcategoria DRE" : "Nova Subcategoria DRE"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="text-muted-foreground font-medium block mb-1">Nome / Rótulo</label>
              <Input
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                placeholder="Ex: Consultoria Contábil"
                className="h-8 text-xs"
              />
            </div>

            {!editingItem && (
              <div>
                <label className="text-muted-foreground font-medium block mb-1">
                  Código Interno (opcional)
                </label>
                <Input
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="Ex: consultoria_contabil"
                  className="h-8 text-xs font-mono"
                />
              </div>
            )}

            <div>
              <label className="text-muted-foreground font-medium block mb-1">Bloco de Destino</label>
              <Select value={formBlock} onValueChange={setFormBlock}>
                <SelectTrigger className="w-full h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80">
                  <SelectValue placeholder="Selecione o bloco" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cogs">2. Custo dos Produtos (CMV)</SelectItem>
                  <SelectItem value="variable">3. Despesas Variáveis</SelectItem>
                  <SelectItem value="fixed">4. Despesas Fixas Operacionais</SelectItem>
                  <SelectItem value="financial">5. Resultado Financeiro</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-muted-foreground font-medium block mb-1">Ordem de Exibição</label>
              <Input
                type="number"
                value={formSortOrder}
                onChange={(e) => setFormSortOrder(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsFormOpen(false)}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSave}
              className="text-xs"
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (isInline) {
    return content;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">Configuração do Plano DRE</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Definição e agrupamento de contas que alimentam o Demonstrativo de Resultados.
          </DialogDescription>
        </DialogHeader>
        {content}
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange?.(false)} className="text-xs">
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
