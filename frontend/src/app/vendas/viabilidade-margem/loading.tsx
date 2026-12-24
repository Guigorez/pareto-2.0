import {
    AuroraPageSkeletonShell,
    Shimmer,
    SkeletonBanner,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando margem rápida">
            <SkeletonBanner actions={2} />

            <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                        <Shimmer className="h-4 w-40" delay={-300} />
                        <Shimmer className="h-8 w-28 rounded-lg" delay={-650} />
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                        {Array.from({ length: 6 }, (_, i) => (
                            <div key={i} className="space-y-2">
                                <Shimmer
                                    className="h-3 w-24"
                                    delay={-350 - i * 150}
                                />
                                <Shimmer
                                    className="h-10 w-full rounded-lg"
                                    delay={-500 - i * 150}
                                    duration={2.9}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--surface-border)] pt-4">
                        <Shimmer className="h-3 w-40" delay={-1100} />
                        <Shimmer className="h-9 w-36 rounded-lg" delay={-1300} />
                    </div>
                </section>

                <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                        <Shimmer className="h-4 w-36" delay={-400} />
                        <Shimmer className="h-8 w-32 rounded-lg" delay={-750} />
                    </div>

                    <div className="mt-6 space-y-4">
                        <Shimmer
                            className="h-10 w-48 max-w-full"
                            delay={-600}
                            duration={3}
                        />
                        <Shimmer
                            className="h-3 w-36 max-w-full"
                            delay={-800}
                        />
                        <div className="space-y-3 pt-2">
                            {Array.from({ length: 4 }, (_, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    <Shimmer
                                        className="h-3 w-24 shrink-0"
                                        delay={-450 - i * 180}
                                    />
                                    <Shimmer
                                        className="h-3 flex-1 rounded-full"
                                        delay={-600 - i * 180}
                                        duration={2.9}
                                    />
                                    <Shimmer
                                        className="h-3.5 w-20 shrink-0"
                                        delay={-750 - i * 180}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="mt-6 border-t border-[var(--surface-border)] pt-4">
                        <Shimmer className="h-3 w-44" delay={-1200} />
                    </div>
                </section>
            </div>

            <SkeletonTableCard rows={5} columns={6} delayMs={180} />
        </AuroraPageSkeletonShell>
    )
}
