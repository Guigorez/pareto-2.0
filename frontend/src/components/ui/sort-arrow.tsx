"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SortArrowProps {
  active?: boolean;
  direction?: "asc" | "desc";
  className?: string;
  iconClassName?: string;
}

export function SortArrow({
  active = false,
  direction = "asc",
  className,
  iconClassName,
}: SortArrowProps) {
  return (
    <span
      data-slot="sort-arrow"
      className={cn("inline-flex size-3.5 items-center justify-center shrink-0", className)}
    >
      {active ? (
        <motion.span
          animate={{ rotate: direction === "asc" ? 0 : 180 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={cn("inline-flex size-3.5 items-center justify-center text-primary", iconClassName)}
        >
          <ArrowUp className="size-3 stroke-[2.5]" />
        </motion.span>
      ) : (
        <ArrowUpDown
          className={cn(
            "size-3 text-muted-foreground/40 opacity-0 group-hover:opacity-100 group-hover/th:opacity-100 transition-opacity",
            iconClassName
          )}
        />
      )}
    </span>
  );
}
