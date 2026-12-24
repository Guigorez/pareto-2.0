"use client";

import React, { useState } from "react";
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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const sizeConfig = SIZE_MAP[size] || SIZE_MAP.md;
  const resolvedSrc = resolveImageUrl(src);
  const showImage = Boolean(resolvedSrc && resolvedSrc !== failedSrc);
  const isLoaded = Boolean(resolvedSrc && loadedSrc === resolvedSrc);

  React.useEffect(() => {
    setLoadedSrc(null);
  }, [resolvedSrc]);

  React.useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0 && resolvedSrc) {
      setLoadedSrc(resolvedSrc);
    }
  }, [resolvedSrc, showImage]);

  return (
    <div
      className={cn(
        sizeConfig.box,
        "group/thumb rounded-lg overflow-hidden bg-card border border-border shrink-0 flex items-center justify-center text-muted-foreground select-none transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:border-ring/35 motion-safe:hover:shadow-xs motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      {showImage ? (
        <img
          ref={imgRef}
          src={resolvedSrc ?? undefined}
          alt={alt}
          className={cn(
            "w-full h-full object-cover transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/thumb:scale-[1.06] motion-reduce:transition-none motion-reduce:transform-none",
            isLoaded ? "opacity-100" : "opacity-0"
          )}
          onLoad={() => {
            if (resolvedSrc) setLoadedSrc(resolvedSrc);
          }}
          onError={() => {
            setLoadedSrc(null);
            if (resolvedSrc) setFailedSrc(resolvedSrc);
          }}
          loading="lazy"
        />
      ) : (
        <span className="inline-flex items-center justify-center motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 motion-safe:duration-200 motion-reduce:animate-none">
          {fallbackIcon || <Package className={cn(sizeConfig.icon, "text-muted-foreground/60")} />}
        </span>
      )}
    </div>
  );
}
