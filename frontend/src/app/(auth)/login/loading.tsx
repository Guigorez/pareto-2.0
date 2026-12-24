import { AuroraBanners } from "@/components/aurora/AuroraBanners"
import {
    Shimmer,
    SKELETON_ENTER,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

import styles from "./login.module.css"

export default function Loading() {
    return (
        <main
            className={styles.page}
            role="status"
            aria-busy="true"
            aria-label="Carregando acesso"
        >
            <div className={cn(styles.shell, SKELETON_ENTER)}>
                <aside className={styles.scenePanel} aria-hidden="true">
                    <AuroraBanners variant="porto" className={styles.scene} />

                    <span className={styles.sceneBadge}>
                        <Shimmer className="size-1.5 rounded-full bg-white/40" delay={-120} />
                        <Shimmer className="h-2 w-32 rounded-full bg-white/25" delay={-220} />
                    </span>

                    <div className={styles.sceneContent}>
                        <Shimmer
                            className="h-3 w-48 max-w-full rounded-full bg-white/25"
                            delay={-280}
                        />
                        <div className="space-y-2.5">
                            <Shimmer
                                className="h-8 w-full max-w-[20ch] rounded-lg bg-white/20"
                                delay={-420}
                                duration={2.9}
                            />
                            <Shimmer
                                className="h-8 w-4/5 rounded-lg bg-white/20"
                                delay={-560}
                                duration={3}
                            />
                        </div>
                        <Shimmer
                            className="h-3.5 w-64 max-w-full rounded-md bg-white/15"
                            delay={-760}
                            duration={2.8}
                        />
                    </div>
                </aside>

                <section className={styles.authPanel} aria-hidden="true">
                    <header className={styles.authHeader}>
                        <Shimmer className="h-7 w-36 rounded-lg" delay={-300} />
                        <Shimmer className="h-8 w-28 rounded-full" delay={-480} />
                    </header>

                    <div className={styles.formArea}>
                        <div className={styles.authBlock}>
                            <Shimmer
                                className="mb-3.5 h-3 w-36 rounded-full"
                                delay={-600}
                            />

                            <div className={styles.cardWrap}>
                                <div className="space-y-5">
                                    <div className="space-y-2.5">
                                        <Shimmer
                                            className="h-9 w-56 max-w-full rounded-lg"
                                            delay={-700}
                                            duration={2.9}
                                        />
                                        <Shimmer
                                            className="h-3.5 w-72 max-w-full rounded-md"
                                            delay={-840}
                                        />
                                    </div>

                                    <div className="space-y-2.5">
                                        <Shimmer
                                            className="h-11 w-full rounded-[10px]"
                                            delay={-960}
                                        />
                                        <Shimmer
                                            className="h-11 w-full rounded-[10px]"
                                            delay={-1080}
                                            duration={2.9}
                                        />
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <Shimmer className="h-px flex-1" delay={-1120} />
                                        <Shimmer
                                            className="h-3 w-12 rounded-full"
                                            delay={-1200}
                                        />
                                        <Shimmer className="h-px flex-1" delay={-1120} />
                                    </div>

                                    <div className="space-y-4">
                                        <div className="space-y-2">
                                            <Shimmer
                                                className="h-3 w-24 rounded-full"
                                                delay={-1260}
                                            />
                                            <Shimmer
                                                className="h-11 w-full rounded-[10px]"
                                                delay={-1380}
                                                duration={2.9}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Shimmer
                                                className="h-3 w-20 rounded-full"
                                                delay={-1460}
                                            />
                                            <Shimmer
                                                className="h-11 w-full rounded-[10px]"
                                                delay={-1580}
                                                duration={2.8}
                                            />
                                        </div>
                                    </div>

                                    <Shimmer
                                        className="h-11 w-full rounded-[10px]"
                                        delay={-1700}
                                        duration={2.9}
                                    />

                                    <div className="flex items-center gap-2">
                                        <Shimmer
                                            className="h-3 w-32 rounded-full"
                                            delay={-1820}
                                        />
                                        <Shimmer
                                            className="h-3 w-28 rounded-full"
                                            delay={-1920}
                                            duration={2.8}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <footer className={styles.footer}>
                        <Shimmer
                            className="h-3 w-64 max-w-full rounded-full"
                            delay={-2040}
                        />
                    </footer>
                </section>
            </div>
        </main>
    )
}
