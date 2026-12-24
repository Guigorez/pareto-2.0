import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

const FUNNEL_STAGES = [
    { labelWidth: "w-36", valueWidth: "w-20", barWidth: "w-11/12" },
    { labelWidth: "w-32", valueWidth: "w-16", barWidth: "w-4/5" },
    { labelWidth: "w-28", valueWidth: "w-20", barWidth: "w-3/5" },
    { labelWidth: "w-24", valueWidth: "w-14", barWidth: "w-2/5" },
]

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando marketing">
            <SkeletonBanner actions={2} />
            <SkeletonKpiStrip count={4} />

            <section
                aria-hidden="true"
                className={`overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--card)] ${SKELETON_ENTER}`}
                style={{ animationDelay: "90ms" }}
            >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--surface-border)] px-4 py-3">
                    <Shimmer className="h-4 w-40" delay={-400} />
                    <Shimmer className="h-8 w-32 rounded-lg" delay={-850} duration={2.9} />
                </div>

                <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                            <Shimmer className="h-3.5 w-28" delay={-500} />
                            <Shimmer className="h-3.5 w-16" delay={-620} />
                        </div>
                        {FUNNEL_STAGES.map((stage, index) => (
                            <div key={index} className="space-y-2">
                                <div className="flex items-center justify-between gap-3">
                                    <Shimmer
                                        className={stage.labelWidth}
                                        delay={-420 - index * 220}
                                    />
                                    <Shimmer
                                        className={stage.valueWidth}
                                        delay={-560 - index * 220}
                                        duration={2.8}
                                    />
                                </div>
                                <div className="h-2.5 overflow-hidden rounded-full bg-muted/50">
                                    <Shimmer
                                        className={`h-full rounded-full ${stage.barWidth}`}
                                        delay={-680 - index * 220}
                                        duration={3}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-4 rounded-lg border border-[var(--surface-border)] bg-muted/20 p-4">
                        <div className="space-y-2">
                            <Shimmer className="h-3.5 w-32" delay={-520} />
                            <Shimmer className="h-7 w-28" delay={-700} duration={2.9} />
                        </div>
                        <div className="space-y-3">
                            {[0, 1, 2].map((item) => (
                                <div
                                    key={item}
                                    className="flex items-center justify-between gap-3 rounded-md border border-[var(--surface-border)] bg-[var(--card)] px-3 py-2.5"
                                >
                                    <div className="min-w-0 flex-1 space-y-1.5">
                                        <Shimmer
                                            className="h-3 w-32 max-w-full"
                                            delay={-760 - item * 220}
                                        />
                                        <Shimmer
                                            className="h-2.5 w-20"
                                            delay={-900 - item * 220}
                                            duration={2.8}
                                        />
                                    </div>
                                    <Shimmer
                                        className="h-5 w-14 rounded-full"
                                        delay={-1020 - item * 220}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <SkeletonTableCard rows={6} columns={5} delayMs={160} />
        </AuroraPageSkeletonShell>
    )
}
