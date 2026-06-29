"use client";

import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Loader2 } from "lucide-react";
import api from "@/services/api";
import { toast } from "sonner";
import { AvailableProduct } from "./types";

interface AddProductDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sheetId: number;
  onAdded: () => void;
}

export function AddProductDialog({ isOpen, onClose, sheetId, onAdded }: AddProductDialogProps) {
  const [products, setProducts] = useState<AvailableProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && sheetId) {
      loadProducts();
      setSelectedIds(new Set());
      setSearchTerm("");
    }
  }, [isOpen, sheetId]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/sales/sop/available-products?sheet_id=${sheetId}`);
      setProducts(data);
    } catch (error) {
      toast.error("Erro ao carregar produtos");
    } finally {
      setLoading(false);
    }
  };

  const filtered = products.filter((p) => {
    const term = searchTerm.toLowerCase();
    return (
      p.product_name.toLowerCase().includes(term) ||
      (p.sku && p.sku.toLowerCase().includes(term))
    );
  });

  const toggleSelection = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleAdd = async () => {
    if (selectedIds.size === 0) return;
    
    setSaving(true);
    try {
      const promises = Array.from(selectedIds).map(matId => 
        api.post(`/sales/sop/sheets/${sheetId}/products`, { material_id: matId })
      );
      await Promise.all(promises);
      toast.success(`${selectedIds.size} produto(s) adicionado(s) com sucesso`);
      onAdded();
      onClose();
    } catch (error) {
      toast.error("Erro ao adicionar produtos");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl bg-white dark:bg-[#0a0a0a] border-slate-100 dark:border-white/[0.08] transition-colors">
        <DialogHeader>
          <DialogTitle className="text-slate-900 dark:text-[#ededed] font-bold">Adicionar Produtos à Aba</DialogTitle>
        </DialogHeader>

        <div className="relative mb-4 mt-2">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-white/40" />
          <Input
            placeholder="Buscar por nome ou SKU..."
            className="pl-9 bg-slate-50 dark:bg-[#000] border-slate-200 dark:border-white/10 text-sm h-9 dark:text-[#ededed] focus-visible:ring-slate-900 dark:focus-visible:ring-white/30 transition-colors"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="border border-slate-100 dark:border-white/[0.08] rounded-lg overflow-hidden h-[400px] flex flex-col transition-colors">
          <div className="grid grid-cols-12 bg-slate-50 dark:bg-[#050505] border-b border-slate-100 dark:border-white/[0.08] px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/40 transition-colors">
            <div className="col-span-1"></div>
            <div className="col-span-3">SKU</div>
            <div className="col-span-8">Produto</div>
          </div>
          
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-0">
            {loading ? (
              <div className="flex justify-center items-center h-full text-slate-400 dark:text-white/50">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Carregando...
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex justify-center items-center h-full text-slate-400 dark:text-white/50 text-sm">
                Nenhum produto disponível encontrado.
              </div>
            ) : (
              <div className="divide-y divide-slate-50 dark:divide-white/[0.08]">
                {filtered.map((p) => (
                  <div
                    key={p.material_id}
                    className="grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.02] cursor-pointer transition-colors"
                    onClick={() => toggleSelection(p.material_id)}
                  >
                    <div className="col-span-1 flex justify-center">
                      <input
                        type="checkbox"
                        className="rounded border-slate-300 dark:border-white/20 text-slate-900 dark:text-white focus:ring-slate-900 dark:focus:ring-white/30 dark:bg-[#000] w-4 h-4 cursor-pointer"
                        checked={selectedIds.has(p.material_id)}
                        onChange={() => {}} // handled by parent div click
                      />
                    </div>
                    <div className="col-span-3 text-[11px] font-mono text-slate-500 dark:text-white/40 truncate pr-2">
                      {p.sku || p.material_id}
                    </div>
                    <div className="col-span-8 text-[12px] font-semibold text-slate-900 dark:text-[#ededed] truncate">
                      {p.product_name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="mt-4 flex items-center justify-between border-t border-slate-100 dark:border-white/[0.08] pt-4 transition-colors">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/40">
            {selectedIds.size} selecionado(s)
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="h-9 dark:border-white/20 dark:text-[#ededed] dark:hover:bg-white/[0.02]">
              Cancelar
            </Button>
            <Button 
              size="sm" 
              onClick={handleAdd}
              disabled={selectedIds.size === 0 || saving}
              className="h-9 bg-slate-900 dark:bg-[#ededed] text-white dark:text-[#000] hover:bg-black dark:hover:bg-white uppercase text-[11px] font-bold tracking-widest transition-colors"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Adicionar"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
