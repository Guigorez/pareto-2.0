import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonTableCard,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

function SkeletonProductGallery() {
    return (
        <div className="flex flex-col gap-3">
            <Shimmer
                className="aspect-[4/3] w-full rounded-xl"
                delay={-360}
                duration={3.1}
            />
            <div className="flex flex-wrap gap-2">
                {Array.from({ length: 5 }, (_, i) => (
                    <Shimmer
                        key={i}
                        className={cn(
                            "size-16 rounded-lg",
                            i === 0 && "ring-2 ring-[var(--surface-border)]"
                        )}
                        delay={-520 - i * 120}
                        duration={2.8}
                    />
                ))}
            </div>
        </div>
    )
}

function SkeletonProductDetails() {
    return (
        <div className="flex flex-col gap-4">
            <div className="space-y-2.5">
                <Shimmer className="h-3 w-44 max-w-full" delay={-420} />
                <Shimmer className="h-7 w-3/4 max-w-full" delay={-560} duration={2.9} />
                <Shimmer className="h-3 w-2/3 max-w-full" delay={-700} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 2 }, (_, i) => (
                    <div
                        key={i}
                        className="space-y-2.5 rounded-xl border border-[var(--surface-border)] p-3.5"
                    >
                        <Shimmer className="h-3 w-24" delay={-820 - i * 160} />
                        <Shimmer
                            className="h-7 w-28 max-w-full"
                            delay={-960 - i * 160}
                            duration={2.9}
                        />
                        <Shimmer className="h-2.5 w-32 max-w-full" delay={-1100 - i * 160} />
                    </div>
                ))}
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-[var(--surface-border)] p-3.5">
                <Shimmer className="size-9 shrink-0 rounded-lg" delay={-1040} />
                <div className="min-w-0 flex-1 space-y-2">
                    <Shimmer className="h-3.5 w-44 max-w-full" delay={-1140} />
                    <Shimmer className="h-2.5 w-56 max-w-full" delay={-1240} duration={2.8} />
                </div>
                <Shimmer className="hidden size-4 shrink-0 sm:block" delay={-1340} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <Shimmer className="h-9 w-36 rounded-lg" delay={-1160} duration={2.9} />
                <Shimmer className="h-9 w-28 rounded-lg" delay={-1300} />
                <Shimmer className="size-9 rounded-lg" delay={-1420} />
            </div>
        </div>
    )
}

function SkeletonProductHero() {
    return (
        <section
            className={cn(
                "grid gap-5 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "80ms" }}
        >
            <SkeletonProductGallery />
            <SkeletonProductDetails />
        </section>
    )
}

function SkeletonSpecCard({ delayMs = 0 }: { delayMs?: number }) {
    return (
        <section
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                SKELETON_ENTER
            )}
            style={{ animationDelay: `${delayMs}ms` }}
        >
            <div className="flex items-center justify-between gap-3">
                <Shimmer className="h-4 w-36" delay={-420} />
                <Shimmer className="h-7 w-24 rounded-lg" delay={-600} duration={2.9} />
            </div>
            <div className="divide-y divide-[var(--surface-border)]">
                {Array.from({ length: 4 }, (_, i) => (
                    <div
                        key={i}
                        className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                        <Shimmer
                            className="h-3 w-24 max-w-full"
                            delay={-720 - i * 150}
                        />
                        <Shimmer
                            className="h-3.5 w-28 max-w-full"
                            delay={-840 - i * 150}
                            duration={2.9}
                        />
                    </div>
                ))}
            </div>
        </section>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando produto do inventário">
            <SkeletonBanner actions={3} />
            <SkeletonProductHero />
            <div className="grid gap-4 lg:grid-cols-2">
                <SkeletonSpecCard delayMs={140} />
                <SkeletonSpecCard delayMs={180} />
            </div>
            <SkeletonTabsBar tabs={3} withSearch={false} />
            <SkeletonTableCard rows={6} columns={4} delayMs={220} />
        </AuroraPageSkeletonShell>
    )
}
