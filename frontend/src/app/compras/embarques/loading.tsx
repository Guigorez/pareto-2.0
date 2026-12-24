import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

function SkeletonRouteMapCard() {
    return (
        <div
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "140ms" }}
        >
            <div className="flex items-center justify-between gap-3">
                <Shimmer className="h-4 w-40" delay={-320} />
                <Shimmer className="h-6 w-24 rounded-full" delay={-480} />
            </div>
            <Shimmer className="h-48 w-full rounded-lg sm:h-56" delay={-640} duration={3} />
            <div className="grid grid-cols-3 gap-3">
                {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="space-y-2">
                        <Shimmer className="h-3 w-16" delay={-800 - i * 160} />
                        <Shimmer className="h-4 w-24 max-w-full" delay={-920 - i * 160} />
                    </div>
                ))}
            </div>
        </div>
    )
}

function SkeletonContainerLoadCard() {
    return (
        <div
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "180ms" }}
        >
            <div className="flex items-center justify-between gap-3">
                <Shimmer className="h-4 w-44" delay={-360} />
                <Shimmer className="h-6 w-20 rounded-full" delay={-520} />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-3 rounded-lg border border-[var(--surface-border)] p-3">
                {Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="flex items-center gap-3">
                        <Shimmer
                            className="h-8 w-8 shrink-0 rounded-md"
                            delay={-680 - i * 140}
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                            <Shimmer
                                className="h-3.5 w-2/3 max-w-full"
                                delay={-760 - i * 140}
                            />
                            <Shimmer
                                className="h-2.5 w-1/3 max-w-full"
                                delay={-840 - i * 140}
                                duration={2.8}
                            />
                        </div>
                        <Shimmer className="h-3.5 w-16" delay={-900 - i * 140} />
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 2 }, (_, i) => (
                    <div key={i} className="space-y-2">
                        <Shimmer className="h-3 w-20" delay={-1100 - i * 160} />
                        <Shimmer className="h-4 w-28 max-w-full" delay={-1200 - i * 160} />
                    </div>
                ))}
            </div>
        </div>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando embarques">
            <SkeletonBanner actions={2} />
            <SkeletonKpiStrip count={4} />
            <div className="grid gap-4 lg:grid-cols-2">
                <SkeletonRouteMapCard />
                <SkeletonContainerLoadCard />
            </div>
            <SkeletonTableCard rows={6} columns={5} delayMs={220} />
        </AuroraPageSkeletonShell>
    )
}
