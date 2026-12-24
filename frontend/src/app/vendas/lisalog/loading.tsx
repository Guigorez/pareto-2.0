import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTabsBar,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando expedição e etiquetas">
            <SkeletonBanner actions={2} />
            <SkeletonKpiStrip count={4} />
            <SkeletonTabsBar tabs={3} withSearch />
            <SkeletonTableCard rows={6} columns={5} delayMs={160} />
        </AuroraPageSkeletonShell>
    )
}
