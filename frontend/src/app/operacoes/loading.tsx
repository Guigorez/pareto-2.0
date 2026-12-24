import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando operações">
            <SkeletonBanner actions={2} />
            <SkeletonKpiStrip count={4} />
            <SkeletonTableCard rows={7} columns={5} delayMs={180} />
        </AuroraPageSkeletonShell>
    )
}
