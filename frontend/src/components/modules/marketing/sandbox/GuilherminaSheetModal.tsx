"use client";

import React from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { GuilherminaModalContent } from "./GuilherminaModalContent";

interface GuilherminaSheetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStage?: "idle" | "running" | "completed";
}

export function GuilherminaSheetModal({
  open,
  onOpenChange,
  initialStage = "idle",
}: GuilherminaSheetModalProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl p-0 bg-card text-foreground border-l border-border flex flex-col h-full shadow-2xl overflow-hidden"
        showCloseButton={false}
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Guilhermina IA - Auditoria de Ads (Gaveta Lateral)</SheetTitle>
        </SheetHeader>

        <GuilherminaModalContent
          variant="sheet"
          onClose={() => onOpenChange(false)}
          initialStage={initialStage}
        />
      </SheetContent>
    </Sheet>
  );
}
