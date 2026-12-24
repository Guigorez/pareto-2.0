import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando página">
            <SkeletonBanner actions={2} />
            <SkeletonKpiStrip count={4} />
            <SkeletonTableCard rows={6} columns={4} delayMs={140} />
        </AuroraPageSkeletonShell>
    )
}
