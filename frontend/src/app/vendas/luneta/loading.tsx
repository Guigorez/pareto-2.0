import {
    AuroraPageSkeletonShell,
    Shimmer,
    SkeletonBanner,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando metas de vendas">
            <SkeletonBanner actions={3} />

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                        <Shimmer className="h-4 w-32" delay={-300} />
                        <Shimmer className="h-8 w-24 rounded-lg" delay={-700} />
                    </div>

                    <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:gap-7">
                        <div className="relative flex size-44 shrink-0 items-center justify-center">
                            <Shimmer
                                className="absolute inset-0 rounded-full"
                                delay={-500}
                                duration={3.1}
                            />
                            <div className="relative flex size-32 flex-col items-center justify-center gap-2 rounded-full border border-[var(--surface-border)] bg-[var(--card)]">
                                <Shimmer className="size-5 rounded-full" delay={-900} />
                                <Shimmer className="h-6 w-16" delay={-1050} duration={2.9} />
                                <Shimmer className="h-2.5 w-12" delay={-1200} />
                            </div>
                        </div>

                        <div className="w-full min-w-0 flex-1 space-y-3">
                            <Shimmer className="h-3 w-32" delay={-650} />
                            <Shimmer
                                className="h-8 w-44 max-w-full"
                                delay={-800}
                                duration={2.9}
                            />
                            <Shimmer className="h-4 w-36" delay={-950} />
                            <Shimmer
                                className="h-3.5 w-48 max-w-full"
                                delay={-1100}
                            />
                            <Shimmer className="h-3 w-28" delay={-1250} duration={2.8} />
                        </div>
                    </div>
                </section>

                <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Shimmer className="h-4 w-36" delay={-400} />
                        <Shimmer className="h-8 w-40 rounded-lg" delay={-750} />
                    </div>

                    <div className="mt-6 space-y-4">
                        {Array.from({ length: 5 }, (_, i) => (
                            <div
                                key={i}
                                className="grid grid-cols-[2.5rem_minmax(0,1fr)_5.5rem] items-center gap-3"
                            >
                                <Shimmer
                                    className="h-4 w-7"
                                    delay={-350 - i * 170}
                                />
                                <div className="space-y-1.5">
                                    <Shimmer
                                        className="h-3 w-28 max-w-full"
                                        delay={-500 - i * 170}
                                    />
                                    <Shimmer
                                        className="h-2.5 w-full rounded-full"
                                        delay={-650 - i * 170}
                                        duration={2.9}
                                    />
                                </div>
                                <Shimmer
                                    className="h-3.5 w-16 justify-self-end"
                                    delay={-800 - i * 170}
                                />
                            </div>
                        ))}
                    </div>
                </section>
            </div>

            <SkeletonTableCard rows={6} columns={5} delayMs={160} />
        </AuroraPageSkeletonShell>
    )
}
