import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonTableCard,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

function SkeletonOperationHero() {
    return (
        <div
            className={cn(
                "flex flex-col gap-5 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "140ms" }}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2.5">
                    <Shimmer className="h-4 w-48 max-w-full" delay={-320} />
                    <Shimmer className="h-3 w-64 max-w-full" delay={-460} />
                </div>
                <Shimmer className="h-7 w-28 rounded-full" delay={-600} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                    <div
                        key={i}
                        className="space-y-2 rounded-lg border border-[var(--surface-border)] p-3"
                    >
                        <Shimmer className="h-3 w-20" delay={-680 - i * 150} />
                        <Shimmer
                            className="h-6 w-28 max-w-full"
                            delay={-800 - i * 150}
                            duration={2.9}
                        />
                        <Shimmer className="h-2.5 w-24 max-w-full" delay={-920 - i * 150} />
                    </div>
                ))}
            </div>

            <div className="flex items-center gap-2">
                {Array.from({ length: 5 }, (_, i) => (
                    <Shimmer
                        key={i}
                        className="h-1.5 flex-1 rounded-full"
                        delay={-1050 - i * 120}
                    />
                ))}
            </div>
        </div>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando planejamento">
            <SkeletonBanner actions={3} />
            <SkeletonTabsBar tabs={4} withSearch={false} />
            <SkeletonOperationHero />
            <SkeletonTableCard rows={7} columns={5} delayMs={220} />
        </AuroraPageSkeletonShell>
    )
}
