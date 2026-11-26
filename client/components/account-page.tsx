import Link from "next/link";
import { ArrowRight, CreditCard, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import type { Project, User } from "../lib/types";
import styles from "./account-page.module.css";

export function AccountPage({ user, project, onLogout, busy }: { user: User; project?: Project; onLogout: () => void; busy: boolean }) {
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "S";
  const billingHref = project ? `/billing?project=${encodeURIComponent(project.id)}` : null;
  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1>Your account, at a glance.</h1>
        <p>View your account details and manage how you access Savoir.</p>
      </header>
      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="account-profile-heading">
          <div className={styles.cardHeading}><div><h2 id="account-profile-heading">Profile details</h2><p>The details associated with your account.</p></div><UserRound size={19} aria-hidden="true" /></div>
          <div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{initials}</span><div><strong>{user.name}</strong><span>{user.email}</span></div></div>
          <dl className={styles.details}><div><dt>Full name</dt><dd>{user.name}</dd></div><div><dt>Email address</dt><dd>{user.email}</dd></div></dl>
          <p className={styles.note}>Contact support if you need to update your account details.</p>
        </section>
        <div className={styles.side}>
          <section className={styles.card} aria-labelledby="account-security-heading">
            <div className={styles.cardHeading}><div><h2 id="account-security-heading">Sign-in and security</h2><p>Manage access to your account.</p></div><ShieldCheck size={19} aria-hidden="true" /></div>
            <div className={styles.action}><span className={styles.actionIcon}><Mail size={18} aria-hidden="true" /></span><div><strong>Password</strong><p>Request a password reset using your account email. Google-only accounts can sign in with Google.</p></div></div>
            <Link className="button" href="/forgot-password">Reset password <ArrowRight size={15} aria-hidden="true" /></Link>
          </section>
          <section className={styles.card} aria-labelledby="account-workspace-heading">
            <div className={styles.cardHeading}><div><h2 id="account-workspace-heading">Workspace</h2><p>Find your projects and billing details.</p></div><CreditCard size={19} aria-hidden="true" /></div>
            <div className={styles.links}><Link href="/projects">Your projects <ArrowRight size={16} aria-hidden="true" /></Link>{billingHref && <Link href={billingHref}>Billing &amp; credits <ArrowRight size={16} aria-hidden="true" /></Link>}<Link href="/help">Help &amp; support <ArrowRight size={16} aria-hidden="true" /></Link></div>
          </section>
        </div>
      </div>
      <section className={`${styles.card} ${styles.session}`} aria-labelledby="account-session-heading"><div><h2 id="account-session-heading">Current session</h2><p>Signed in as {user.email}</p></div><button type="button" className="button" onClick={onLogout} disabled={busy}><LogOut size={15} aria-hidden="true" /> Sign out</button></section>
    </div>
  );
}
