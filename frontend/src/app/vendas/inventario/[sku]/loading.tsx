import {
    AuroraPageSkeletonShell,
    Shimmer,
    SkeletonBanner,
    SkeletonTabsBar,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando ficha do produto">
            <SkeletonBanner compact actions={2} />

            <section className="rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-5 sm:p-6">
                <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
                    <div className="space-y-3">
                        <Shimmer
                            className="aspect-square w-full max-w-[320px] rounded-xl"
                            delay={-400}
                            duration={3.1}
                        />
                        <div className="flex gap-2">
                            {Array.from({ length: 4 }, (_, i) => (
                                <Shimmer
                                    key={i}
                                    className="size-12 rounded-lg"
                                    delay={-700 - i * 140}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="min-w-0 space-y-5">
                        <div className="space-y-2.5">
                            <Shimmer className="h-3 w-24" delay={-350} />
                            <Shimmer
                                className="h-8 w-64 max-w-full"
                                delay={-500}
                                duration={2.9}
                            />
                            <Shimmer className="h-3.5 w-40" delay={-650} />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                            {Array.from({ length: 3 }, (_, i) => (
                                <div
                                    key={i}
                                    className="space-y-2 rounded-xl border border-[var(--surface-border)] p-4"
                                >
                                    <Shimmer
                                        className="h-3 w-20"
                                        delay={-500 - i * 180}
                                    />
                                    <Shimmer
                                        className="h-6 w-24 max-w-full"
                                        delay={-650 - i * 180}
                                        duration={2.9}
                                    />
                                    <Shimmer
                                        className="h-2.5 w-16"
                                        delay={-800 - i * 180}
                                    />
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <Shimmer className="h-9 w-32 rounded-lg" delay={-900} />
                            <Shimmer className="h-9 w-28 rounded-lg" delay={-1050} />
                            <Shimmer className="h-9 w-36 rounded-lg" delay={-1200} />
                        </div>
                    </div>
                </div>
            </section>

            <SkeletonTabsBar tabs={3} withSearch={false} />
            <SkeletonTableCard rows={7} columns={5} delayMs={160} />
        </AuroraPageSkeletonShell>
    )
}
