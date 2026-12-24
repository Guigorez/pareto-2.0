import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

function SkeletonNcmList() {
    return (
        <div
            className={cn(
                "overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--card)]",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "140ms" }}
        >
            <div className="space-y-3 border-b border-[var(--surface-border)] px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                    <Shimmer className="h-4 w-32" delay={-320} />
                    <Shimmer className="h-5 w-16 rounded-full" delay={-460} />
                </div>
                <Shimmer className="h-8 w-full rounded-lg" delay={-560} />
            </div>
            <div className="divide-y divide-[var(--surface-border)]">
                {Array.from({ length: 8 }, (_, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1 space-y-2">
                            <Shimmer
                                className="h-3.5 w-40 max-w-full"
                                delay={-620 - i * 140}
                            />
                            <Shimmer
                                className="h-2.5 w-28 max-w-full"
                                delay={-720 - i * 140}
                                duration={2.8}
                            />
                        </div>
                        <Shimmer
                            className="h-5 w-14 rounded-full"
                            delay={-800 - i * 140}
                        />
                    </div>
                ))}
            </div>
        </div>
    )
}

function SkeletonTaxDetailPanel() {
    return (
        <div
            className={cn(
                "flex flex-col gap-5 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "200ms" }}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2.5">
                    <Shimmer className="h-5 w-48 max-w-full" delay={-360} />
                    <Shimmer className="h-3.5 w-64 max-w-full" delay={-500} />
                </div>
                <Shimmer className="h-8 w-24 rounded-lg" delay={-640} />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }, (_, i) => (
                    <div
                        key={i}
                        className="space-y-2 rounded-lg border border-[var(--surface-border)] p-3"
                    >
                        <Shimmer className="h-3 w-20" delay={-700 - i * 160} />
                        <Shimmer
                            className="h-7 w-24 max-w-full"
                            delay={-820 - i * 160}
                            duration={2.9}
                        />
                    </div>
                ))}
            </div>

            <div className="space-y-4 rounded-lg border border-[var(--surface-border)] p-4">
                <Shimmer className="h-4 w-36" delay={-940} />
                <div className="grid gap-4 sm:grid-cols-2">
                    {Array.from({ length: 4 }, (_, i) => (
                        <div key={i} className="space-y-2">
                            <Shimmer className="h-3 w-24" delay={-1020 - i * 140} />
                            <Shimmer
                                className="h-9 w-full rounded-lg"
                                delay={-1100 - i * 140}
                                duration={2.8}
                            />
                        </div>
                    ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Shimmer className="h-3.5 w-40 max-w-full" delay={-1300} />
                    <Shimmer className="h-9 w-32 rounded-lg" delay={-1420} />
                </div>
            </div>
        </div>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando tributos e NCMs">
            <SkeletonBanner actions={3} />
            <div className="grid gap-4 lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">
                <SkeletonNcmList />
                <SkeletonTaxDetailPanel />
            </div>
        </AuroraPageSkeletonShell>
    )
}
