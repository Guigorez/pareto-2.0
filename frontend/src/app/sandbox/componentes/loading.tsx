import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonCardGrid,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell
            label="Carregando laboratório de componentes"
            className="max-w-[1500px] py-6"
        >
            <SkeletonBanner compact actions={1} />
            <SkeletonCardGrid count={9} columns={3} delayMs={100} />
        </AuroraPageSkeletonShell>
    )
}
