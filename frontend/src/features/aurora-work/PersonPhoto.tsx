"use client"

import { useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"

export function PersonPhoto({ src, children }: { src?: string; children: ReactNode }) {
  const [failed, setFailed] = useState<string>()
  const [loadedSrc, setLoadedSrc] = useState<string>()
  if (!src || failed === src) return <>{children}</>

  const loaded = loadedSrc === src

  return (
    // Profile images can be inline data URLs or external identity-provider URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className={cn(
        "size-full rounded-full object-cover transition-[opacity,transform,filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        loaded ? "scale-100 opacity-100 blur-[0px]" : "scale-[1.03] opacity-0 blur-[2px]",
      )}
      decoding="async"
      draggable={false}
      onLoad={() => setLoadedSrc(src)}
      onError={() => setFailed(src)}
    />
  )
}
