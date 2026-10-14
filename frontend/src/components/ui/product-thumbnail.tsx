"use client";

import React, { useState, useEffect } from "react";
import { Package } from "lucide-react";
import { cn, resolveImageUrl } from "@/lib/utils";

export interface ProductThumbnailProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string | null;
  alt?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  fallbackIcon?: React.ReactNode;
}

const SIZE_MAP: Record<"xs" | "sm" | "md" | "lg" | "xl", { box: string; icon: string }> = {
  xs: { box: "w-7 h-7", icon: "w-3.5 h-3.5" },
  sm: { box: "w-8 h-8", icon: "w-4 h-4" },
  md: { box: "w-9 h-9", icon: "w-4 h-4" },
  lg: { box: "w-11 h-11", icon: "w-5 h-5" },
  xl: { box: "w-14 h-14", icon: "w-6 h-6" },
};

export function ProductThumbnail({
  src,
  alt = "Produto",
  size = "md",
  className,
  fallbackIcon,
  ...props
}: ProductThumbnailProps) {
  const [hasError, setHasError] = useState(false);
  const sizeConfig = SIZE_MAP[size] || SIZE_MAP.md;
  const resolvedSrc = resolveImageUrl(src);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  return (
    <div
      className={cn(
        sizeConfig.box,
        "rounded-lg overflow-hidden bg-card border border-border shrink-0 flex items-center justify-center text-muted-foreground select-none transition-all",
        className
      )}
      {...props}
    >
      {resolvedSrc && !hasError ? (
        <img
          src={resolvedSrc}
          alt={alt}
          className="w-full h-full object-cover"
          onError={() => setHasError(true)}
          loading="lazy"
        />
      ) : (
        fallbackIcon || <Package className={cn(sizeConfig.icon, "text-muted-foreground/60")} />
      )}
    </div>
  );
}
