"use client";

import React from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { GuilherminaModalContent } from "./GuilherminaModalContent";

interface GuilherminaDialogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStage?: "idle" | "running" | "completed";
}

export function GuilherminaDialogModal({
  open,
  onOpenChange,
  initialStage = "idle",
}: GuilherminaDialogModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-4xl sm:max-w-4xl w-full p-0 bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[85vh] max-h-[85vh]"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Guilhermina IA - Auditoria de Ads (Modal Centralizado)</DialogTitle>

        <GuilherminaModalContent
          variant="dialog"
          onClose={() => onOpenChange(false)}
          initialStage={initialStage}
        />
      </DialogContent>
    </Dialog>
  );
}
