"use client";

import React, { useState, memo } from "react";
import { Plus, MoreVertical, Edit2, Trash2, Search, X, FolderPlus, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { SOPSheet } from "./types";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
  };

  const handleSaveEdit = () => {
    if (editingId && editName.trim()) {
      onUpdate(editingId, editName.trim());
    }
    setEditingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSaveEdit();
    if (e.key === "Escape") setEditingId(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-2.5 gap-2.5 shrink-0">
        
        {/* Left Side: Family Tabs (Executive Segmented Tabs) */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-850 p-0.5 text-xs gap-0.5 shadow-2xs">
            {sheets.map((sheet) => {
              const isActive = sheet.id === activeSheetId;
              return (
                <div
                  key={sheet.id}
                  className={cn(
                    "group relative flex items-center px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer select-none",
                    isActive
                      ? "bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 shadow-2xs font-medium"
                      : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                  onClick={() => onSelect(sheet.id)}
                  onDoubleClick={() => handleStartEdit(sheet)}
                >
                  {editingId === sheet.id ? (
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={handleSaveEdit}
                      onKeyDown={handleKeyDown}
                      onClick={(e) => e.stopPropagation()}
                      className="h-5 w-24 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded px-1.5 text-[11px] font-medium outline-none text-zinc-900 dark:text-zinc-100"
                    />
                  ) : (
                    <span>{sheet.name}</span>
                  )}

                  <div className="ml-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <button className="p-0.5 rounded hover:bg-zinc-200/50 dark:hover:bg-zinc-700/50 text-inherit cursor-pointer">
                          <MoreVertical className="w-3 h-3" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-36 bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 shadow-lg rounded-md text-xs">
                        <DropdownMenuItem onClick={() => handleStartEdit(sheet)} className="text-xs cursor-pointer gap-2">
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Renomear</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onDelete(sheet.id)} className="text-xs cursor-pointer gap-2 text-destructive focus:text-destructive">
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir Aba</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCreateOpen(true)}
            className="h-7.5 px-2.5 text-[11px] font-normal bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 gap-1.5 shadow-2xs rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-zinc-400" />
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
              className="h-8 pl-8 pr-7 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 shadow-2xs rounded-md focus-visible:ring-1 focus-visible:ring-zinc-400"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {activeSheetId && (
            <Button
              size="sm"
              onClick={onAddProduct}
              className="h-8 px-3 text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white gap-1.5 shadow-2xs shrink-0 cursor-pointer rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Produto</span>
            </Button>
          )}
        </div>
      </div>

      {/* Create Sheet Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold font-display">Nova Família de Produtos</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Nome da Família / Categoria</label>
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
    </>
  );
});
