import Image from "next/image";
import styles from "./login/login.module.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <section className={styles.authPanel} aria-label="Acesso ao Pareto">
          <div className={styles.brand}>
            <Image src="/logos/pareto.svg" width={34} height={34} alt="" />
            <span>Pareto</span>
          </div>
          <div className={styles.formArea}>{children}</div>
          <footer className={styles.footer}>© {new Date().getFullYear()} Pareto</footer>
        </section>
        <aside className={styles.featurePanel} aria-label="Sobre o Pareto">
          <div className={styles.featureMark} aria-hidden="true">
            <span /><span /><span /><span />
          </div>
          <div className={styles.featureCopy}>
            <p>Um lugar para acompanhar a operação e transformar informação em decisões.</p>
            <span>Pareto · Sistema Operacional do Economista</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
