"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function PurchasesPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/compras/embarques");
  }, [router]);

  return (
    <div
      aria-hidden="true"
      className="flex min-h-[50vh] items-center justify-center motion-safe:animate-page-enter"
    >
      <span className="h-1.5 w-16 rounded-full bg-muted motion-safe:animate-pulse-soft" />
    </div>
  );
}
