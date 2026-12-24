import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonKpiStrip,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

function SkeletonUploadPanel() {
    return (
        <section
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "120ms" }}
        >
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[var(--surface-border)] px-4 py-10">
                <Shimmer className="size-11 rounded-full" delay={-340} />
                <Shimmer
                    className="h-4 w-56 max-w-full"
                    delay={-480}
                    duration={2.9}
                />
                <Shimmer className="h-3 w-72 max-w-full" delay={-620} />
                <Shimmer className="h-3 w-52 max-w-full" delay={-720} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--surface-border)] p-4">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Shimmer className="size-9 shrink-0 rounded-lg" delay={-820} />
                    <div className="min-w-0 flex-1 space-y-2">
                        <Shimmer
                            className="h-3.5 w-48 max-w-full"
                            delay={-940}
                            duration={2.9}
                        />
                        <Shimmer className="h-2.5 w-40 max-w-full" delay={-1040} />
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Shimmer className="h-8 w-32 rounded-lg" delay={-1120} />
                    <Shimmer className="h-8 w-24 rounded-lg" delay={-1240} />
                </div>
            </div>

            <Shimmer className="h-3 w-3/4 max-w-full" delay={-1340} />
        </section>
    )
}

function SkeletonGuidePanel() {
    return (
        <aside
            className={cn(
                "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "180ms" }}
        >
            <div className="space-y-2">
                <Shimmer className="h-4 w-32" delay={-420} />
                <Shimmer className="h-3 w-64 max-w-full" delay={-560} duration={2.9} />
            </div>

            <ol className="space-y-4">
                {Array.from({ length: 3 }, (_, i) => (
                    <li key={i} className="flex items-start gap-3">
                        <Shimmer
                            className="mt-0.5 size-6 shrink-0 rounded-full"
                            delay={-680 - i * 180}
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                            <Shimmer
                                className="h-3.5 w-48 max-w-full"
                                delay={-800 - i * 180}
                                duration={2.9}
                            />
                            <Shimmer
                                className="h-3 w-full"
                                delay={-900 - i * 180}
                            />
                            <Shimmer
                                className="h-3 w-4/5"
                                delay={-980 - i * 180}
                                duration={2.8}
                            />
                        </div>
                    </li>
                ))}
            </ol>
        </aside>
    )
}

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando expedição e etiquetas">
            <SkeletonBanner actions={2} />
            <SkeletonKpiStrip count={4} />
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                <SkeletonUploadPanel />
                <SkeletonGuidePanel />
            </div>
        </AuroraPageSkeletonShell>
    )
}
