import Link from "next/link";
import { SavoirLogo } from "./savoir-logo";
import type { ReactNode } from "react";
import styles from "./auth-layout.module.css";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className={`login-page ${styles.shell}`}>
      <section className="login-story" aria-label="About Savoir">
        <Link className="brand" href="/" aria-label="Savoir home">
          <SavoirLogo className="savoir-logo" />
        </Link>
        <div className={styles.storyContent}>
          <p className="eyebrow">AI answer visibility</p>
          <h1>Understand where your brand appears in AI answers</h1>
          <p>
            Follow brand mentions, review the sources behind answers, and find
            opportunities to improve your visibility.
          </p>
          <div className={styles.preview} aria-label="Illustrative answer record">
            <div className={styles.previewTop}>
              <span>Answer record</span>
              <span className={styles.example}>Illustrative example</span>
            </div>
            <div className={styles.question}>How is your brand described?</div>
            <div className={styles.answer}>
              <div>
                <strong>Brand mention found</strong>
                <p>Your brand appears in an answer alongside cited sources.</p>
              </div>
            </div>
            <div className={styles.previewBottom}>
              <span>01 &nbsp; Source evidence</span>
              <span>Review citations ?</span>
            </div>
          </div>
        </div>
        <div className={styles.storyFooter}>
          <span>Evidence for AI search visibility</span>
          <span>Savoir</span>
        </div>
      </section>
      <section className="login-form" aria-label="Your Savoir account">
        <div className="login-card">{children}</div>
        <p className="login-footer">Savoir &middot; Your brand, understood.</p>
      </section>
    </main>
  );
}
