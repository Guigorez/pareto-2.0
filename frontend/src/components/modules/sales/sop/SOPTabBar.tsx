"use client";

import React, { useState, memo } from "react";
import { Plus, MoreVertical, Edit2, Trash2, Search, X } from "lucide-react";
import { SOPSheet } from "./types";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { BareButton, Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";

interface SOPTabBarProps {
  sheets: SOPSheet[];
  activeSheetId: number | null;
  onSelect: (id: number) => void;
  onCreate: (name: string) => void;
  onUpdate: (id: number, name: string) => void;
  onDelete: (id: number) => void;
  onAddProduct: () => void;
  searchTerm: string;
  setSearchTerm: (s: string) => void;
}

export const SOPTabBar = memo(function SOPTabBar({ 
  sheets, activeSheetId, onSelect, onCreate, onUpdate, onDelete,
  onAddProduct, searchTerm, setSearchTerm
}: SOPTabBarProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [newSheetName, setNewSheetName] = useState("");
  
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");

  const handleCreate = () => {
    if (!newSheetName.trim()) return;
    onCreate(newSheetName.trim());
    setNewSheetName("");
    setIsCreateOpen(false);
  };

  const handleStartEdit = (sheet: SOPSheet) => {
    setEditingId(sheet.id);
    setEditName(sheet.name);
    setIsEditOpen(true);
  };

  const handleSaveEdit = () => {
    if (editingId && editName.trim()) {
      onUpdate(editingId, editName.trim());
    }
    setEditingId(null);
    setIsEditOpen(false);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-4 py-2.5 gap-2.5 shrink-0">
        
        {/* Left Side: Family Tabs (MoleUI Segmented Tabs) */}
        <div className="flex items-center gap-2 flex-wrap">
          <SegmentedControl<string>
            size="sm"
            aria-label="Família de produtos"
            value={activeSheetId === null ? "" : String(activeSheetId)}
            onChange={(id) => onSelect(Number(id))}
            items={sheets.map((sheet) => ({
              id: String(sheet.id),
              label: sheet.name,
              title: "Clique para selecionar; duplo clique ou menu para renomear",
              onDoubleClick: () => handleStartEdit(sheet),
              action: (
                <div className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <BareButton type="button" aria-label={`Ações para ${sheet.name}`} className="rounded p-1 text-current hover:bg-muted/70">
                        <MoreVertical className="size-3" />
                      </BareButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem onClick={() => handleStartEdit(sheet)}>
                        <Edit2 className="size-3.5" />
                        <span>Renomear</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => onDelete(sheet.id)}>
                        <Trash2 className="size-3.5" />
                        <span>Excluir Aba</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ),
            }))}
          />

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="h-8 px-3 text-xs font-medium gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Nova Família</span>
          </Button>
        </div>

        {/* Right Side: Search and Product Management */}
        <div className="flex items-center gap-2.5 flex-1 max-w-sm justify-end">
          <div className="relative w-full max-w-[220px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <Input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar SKU ou Produto..."
              className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 rounded-lg"
            />
            {searchTerm && (
              <BareButton
                onClick={() => setSearchTerm("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </BareButton>
            )}
          </div>

          {activeSheetId && (
            <Button
              size="sm"
              onClick={onAddProduct}
              className="h-8 px-3 text-xs font-medium gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Produto</span>
            </Button>
          )}
        </div>
      </div>

      {/* Create Sheet Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Nova Família de Produtos</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-950 dark:text-zinc-50">Nome da Família / Categoria</label>
              <Input
                autoFocus
                placeholder="Ex: Fritadeiras, Panelas, Cafeteiras..."
                value={newSheetName}
                onChange={(e) => setNewSheetName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setIsCreateOpen(false)} className="text-xs">
              Cancelar
            </Button>
            <Button size="sm" onClick={handleCreate} disabled={!newSheetName.trim()} className="text-xs">
              Criar Família
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditOpen} onOpenChange={(open) => {
        setIsEditOpen(open);
        if (!open) setEditingId(null);
      }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Renomear família</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5 py-2">
            <label htmlFor="edit-family-name" className="text-xs font-medium text-foreground">Nome da família / categoria</label>
            <Input
              id="edit-family-name"
              autoFocus
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && handleSaveEdit()}
              className="h-9 text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setIsEditOpen(false)} className="text-xs">Cancelar</Button>
            <Button size="sm" onClick={handleSaveEdit} disabled={!editName.trim()} className="text-xs">Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
});
