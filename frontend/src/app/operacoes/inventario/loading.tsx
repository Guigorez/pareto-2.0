import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

const MAP_HEIGHTS = ["h-16", "h-24", "h-12", "h-20"]

function SkeletonInventoryMap() {
    return (
        <section
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "120ms" }}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                    <Shimmer className="h-4 w-40" delay={-340} />
                    <Shimmer className="h-3 w-52 max-w-full" delay={-480} duration={2.9} />
                </div>
                <Shimmer className="h-6 w-24 rounded-full" delay={-620} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {MAP_HEIGHTS.map((height, i) => (
                    <div
                        key={i}
                        className="flex flex-col justify-between gap-3 rounded-lg border border-[var(--surface-border)] p-3"
                    >
                        <div className="space-y-2">
                            <Shimmer
                                className="h-3 w-24 max-w-full"
                                delay={-700 - i * 150}
                            />
                            <Shimmer
                                className="h-4 w-20 max-w-full"
                                delay={-820 - i * 150}
                                duration={2.9}
                            />
                        </div>
                        <div className="flex items-end">
                            <Shimmer
                                className={cn("w-full rounded-md", height)}
                                delay={-940 - i * 150}
                                duration={3}
                            />
                        </div>
                    </div>
                ))}
            </div>
        </section>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando inventário">
            <SkeletonBanner actions={4} />
            <SkeletonKpiStrip count={4} />
            <SkeletonInventoryMap />
            <SkeletonTabsBar tabs={2} withSearch />
            <SkeletonTableCard rows={7} columns={5} delayMs={220} />
        </AuroraPageSkeletonShell>
    )
}
