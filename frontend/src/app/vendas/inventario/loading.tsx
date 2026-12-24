import {
    AuroraPageSkeletonShell,
    Shimmer,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTabsBar,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando inventário">
            <SkeletonBanner actions={4} />
            <SkeletonKpiStrip count={4} />

            <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-2">
                        <Shimmer className="h-4 w-40" delay={-400} />
                        <Shimmer className="h-3 w-56 max-w-full" delay={-650} />
                    </div>
                    <Shimmer className="h-8 w-32 rounded-lg" delay={-850} />
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
                    <div className="relative h-64 overflow-hidden rounded-xl border border-[var(--surface-border)] bg-muted/20 sm:h-72">
                        <div className="absolute inset-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {Array.from({ length: 5 }, (_, i) => (
                                <Shimmer
                                    key={i}
                                    className="h-full min-h-20 rounded-lg"
                                    delay={-500 - i * 180}
                                    duration={3}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3 rounded-xl border border-[var(--surface-border)] p-4">
                        <Shimmer className="h-3 w-28" delay={-600} />
                        {Array.from({ length: 5 }, (_, i) => (
                            <div key={i} className="flex items-center gap-2.5">
                                <Shimmer
                                    className="size-3 shrink-0 rounded-full"
                                    delay={-450 - i * 160}
                                />
                                <Shimmer
                                    className="h-3 flex-1"
                                    delay={-550 - i * 160}
                                />
                                <Shimmer
                                    className="h-3 w-10 shrink-0"
                                    delay={-650 - i * 160}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <SkeletonTabsBar tabs={3} withSearch />
            <SkeletonTableCard rows={7} columns={5} delayMs={180} />
        </AuroraPageSkeletonShell>
    )
}
