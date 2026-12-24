import {
    AuroraPageSkeletonShell,
    SKELETON_ENTER,
    Shimmer,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando conciliação de marketplaces">
            <SkeletonBanner />
            <SkeletonTabsBar tabs={2} withSearch={false} />
            <SkeletonKpiStrip count={4} />

            <section
                className={cn(
                    "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4",
                    SKELETON_ENTER
                )}
                style={{ animationDelay: "120ms" }}
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-2">
                        <Shimmer className="h-4 w-40" delay={-420} />
                        <Shimmer className="h-3 w-64 max-w-full" delay={-640} duration={2.9} />
                    </div>
                    <Shimmer className="h-6 w-24 rounded-full" delay={-920} />
                </div>

                <Shimmer
                    className="h-36 w-full rounded-xl"
                    delay={-1080}
                    duration={3.1}
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-2">
                        <Shimmer className="h-3.5 w-48 max-w-full" delay={-1260} />
                        <Shimmer
                            className="h-2.5 w-64 max-w-full"
                            delay={-1400}
                            duration={2.8}
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Shimmer className="h-9 w-32 rounded-lg" delay={-1560} />
                        <Shimmer className="h-9 w-24 rounded-lg" delay={-1740} />
                    </div>
                </div>
            </section>

            <SkeletonTableCard rows={6} columns={5} delayMs={200} />
        </AuroraPageSkeletonShell>
    )
}
