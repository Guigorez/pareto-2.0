import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

function SkeletonFieldColumn({ delay = 0 }: { delay?: number }) {
    return (
        <div className="space-y-2">
            <Shimmer className="h-3 w-20" delay={delay} />
            <Shimmer className="h-9 w-full rounded-lg" delay={delay - 120} duration={2.9} />
        </div>
    )
}

function SkeletonFormCard() {
    return (
        <section
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "120ms" }}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                    <Shimmer className="h-4 w-40" delay={-320} />
                    <Shimmer className="h-3 w-56 max-w-full" delay={-480} duration={2.9} />
                </div>
                <Shimmer className="h-8 w-28 rounded-lg" delay={-680} />
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <Shimmer className="h-9 w-full rounded-lg" delay={-820} />
                <Shimmer className="h-9 w-28 rounded-lg" delay={-980} />
            </div>

            {[0, 1].map((section) => (
                <div key={section} className="space-y-3 rounded-lg border border-[var(--surface-border)] p-4">
                    <div className="flex items-center justify-between gap-3">
                        <Shimmer className="h-3.5 w-32" delay={-560 - section * 180} />
                        <Shimmer
                            className="h-6 w-20 rounded-full"
                            delay={-700 - section * 180}
                            duration={2.8}
                        />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {Array.from({ length: 6 }, (_, i) => (
                            <SkeletonFieldColumn
                                key={i}
                                delay={-840 - section * 180 - i * 130}
                            />
                        ))}
                    </div>
                </div>
            ))}

            <div className="space-y-3 rounded-lg border border-[var(--surface-border)] p-4">
                <div className="flex items-center justify-between gap-3">
                    <Shimmer className="h-3.5 w-36" delay={-1100} />
                    <Shimmer className="h-8 w-24 rounded-lg" delay={-1240} />
                </div>
                {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_120px_auto]">
                        <SkeletonFieldColumn delay={-1320 - i * 160} />
                        <SkeletonFieldColumn delay={-1400 - i * 160} />
                        <SkeletonFieldColumn delay={-1480 - i * 160} />
                        <div className="flex items-end">
                            <Shimmer
                                className="h-9 w-9 rounded-lg"
                                delay={-1560 - i * 160}
                                duration={2.8}
                            />
                        </div>
                    </div>
                ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--surface-border)] pt-4">
                <Shimmer className="h-9 w-24 rounded-lg" delay={-1200} />
                <Shimmer className="h-9 w-36 rounded-lg" delay={-1340} duration={2.9} />
            </div>
        </section>
    )
}

function SkeletonSideCard() {
    return (
        <aside
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "180ms" }}
        >
            <div className="flex items-center justify-between gap-3">
                <Shimmer className="h-4 w-32" delay={-360} />
                <Shimmer className="h-6 w-20 rounded-full" delay={-520} duration={2.8} />
            </div>

            <div className="space-y-3 rounded-lg border border-[var(--surface-border)] p-3">
                {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                            <Shimmer
                                className="h-3.5 w-2/3 max-w-full"
                                delay={-640 - i * 150}
                            />
                            <Shimmer
                                className="h-2.5 w-1/2 max-w-full"
                                delay={-740 - i * 150}
                                duration={2.8}
                            />
                        </div>
                        <Shimmer
                            className="h-4 w-16 shrink-0"
                            delay={-840 - i * 150}
                            duration={3}
                        />
                    </div>
                ))}
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--surface-border)] p-3">
                <Shimmer className="h-3 w-24" delay={-900} />
                <Shimmer className="h-7 w-32 max-w-full" delay={-1040} duration={2.9} />
                <Shimmer className="h-2.5 w-40 max-w-full" delay={-1160} />
            </div>

            <div className="flex flex-col gap-2">
                <Shimmer className="h-9 w-full rounded-lg" delay={-1260} />
                <Shimmer className="h-9 w-full rounded-lg" delay={-1380} duration={2.9} />
            </div>
        </aside>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando Correios">
            <SkeletonBanner actions={3} />
            <SkeletonTabsBar tabs={2} withSearch={false} />
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
                <SkeletonFormCard />
                <SkeletonSideCard />
            </div>
        </AuroraPageSkeletonShell>
    )
}
