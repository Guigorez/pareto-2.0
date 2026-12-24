"use client";

import { SignIn } from "@clerk/nextjs";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useMediaQuery } from "@/hooks/use-media-query";
import { AuroraBanners } from "@/components/aurora/AuroraBanners";
import { AuroraBrand } from "@/components/aurora/AuroraBrand";
import { AuroraPageTransition } from "@/components/aurora/AuroraMotion";
import "@/components/aurora/aurora-tokens.css";
import styles from "./login.module.css";

const clerkAppearance = {
  layout: {
    unsafe_disableDevelopmentModeWarnings: true,
  },
  elements: {
    rootBox: styles.clerkRoot,
    cardBox: styles.clerkCardBox,
    card: styles.clerkCard,
    main: styles.clerkMain,
    header: styles.clerkHeader,
    headerTitle: styles.clerkTitle,
    headerSubtitle: styles.clerkSubtitle,
    socialButtons: styles.clerkSocialButtons,
    socialButtonsBlockButton: styles.clerkSocialButton,
    socialButtonsBlockButtonText: styles.clerkSocialText,
    lastAuthenticationStrategyBadge: styles.clerkLastUsedBadge,
    dividerRow: styles.clerkDividerRow,
    dividerLine: styles.clerkDividerLine,
    dividerText: styles.clerkDividerText,
    formFieldLabel: styles.clerkLabel,
    formFieldInput: styles.clerkInput,
    formFieldErrorText: styles.clerkErrorText,
    formButtonPrimary: styles.clerkPrimaryButton,
    alert: styles.clerkAlert,
    footer: styles.clerkFooter,
    footerAction: styles.clerkFooterAction,
    footerActionText: styles.clerkFooterActionText,
    footerActionLink: styles.clerkLink,
    footerPages: styles.clerkFooterPages,
  },
};

export default function LoginPage() {
  const mobile = useMediaQuery("(max-width: 767px)");
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.scenePanel} aria-label="Pareto Aurora">
          <AuroraBanners variant="porto" className={styles.scene} />
          <span className={styles.sceneBadge}>
            <span className={styles.sceneBadgeDot} aria-hidden="true" />
            Pareto Aurora · Desktop
          </span>
          <div className={styles.sceneContent}>
            <p className={styles.sceneEyebrow}>Sistema Operacional do Economista</p>
            <p className={styles.sceneTitle}>
              Um lugar para acompanhar a operação e transformar informação em <em>decisões</em>.
            </p>
            <p className={styles.sceneCopy}>
              Do porto ao resultado: uma leitura só, do começo ao fim do dia.
            </p>
          </div>
        </aside>

        <section className={styles.authPanel} aria-label="Acesso ao Pareto">
          <header className={styles.authHeader}>
            <div className={styles.brand}>
              <AuroraBrand
                product={mobile ? "aurora" : undefined}
                variant="full"
                height={mobile ? 24 : 28}
              />
            </div>

            <div className={styles.themeToggle} role="group" aria-label="Tema da interface">
              <button
                type="button"
                className={styles.themeOption}
                aria-pressed={!isDark}
                onClick={() => setTheme("light")}
              >
                <Sun aria-hidden="true" />
                <span>Dia</span>
              </button>
              <button
                type="button"
                className={styles.themeOption}
                aria-pressed={isDark}
                onClick={() => setTheme("dark")}
              >
                <Moon aria-hidden="true" />
                <span>Noite</span>
              </button>
            </div>
          </header>

          <div className={styles.formArea}>
            <div className={styles.authBlock}>
              <p className={styles.formEyebrow}>Acesso ao workspace</p>
              <AuroraPageTransition className={styles.cardWrap} delay={0.08}>
                <SignIn
                  routing="hash"
                  forceRedirectUrl={mobile ? "/home" : "/vendas"}
                  appearance={clerkAppearance}
                />
              </AuroraPageTransition>
            </div>
          </div>

          <footer className={styles.footer}>
            © {new Date().getFullYear()} Pareto · Sistema Operacional do Economista
          </footer>
        </section>
      </div>
    </main>
  );
}
