"use client"

import { useState, type ReactNode } from "react"

export function PersonPhoto({ src, children }: { src?: string; children: ReactNode }) {
  const [failed, setFailed] = useState<string>()
  if (!src || failed === src) return <>{children}</>

  return (
    // Profile images can be inline data URLs or external identity-provider URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="size-full rounded-full object-cover"
      onError={() => setFailed(src)}
    />
  )
}
