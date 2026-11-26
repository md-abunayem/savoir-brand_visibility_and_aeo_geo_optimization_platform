"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { AuthLayout } from "../../../components/auth-layout";
import { GoogleAuthButton } from "../../../components/google-button";
import { api } from "../../../lib/api";

export default function OperatorLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      await api.request("/v1/auth/login", {
        method: "POST",
        auth: false,
        body: { email: String(data.get("email")).trim(), password: String(data.get("password")) },
      });
      router.replace("/operator");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not sign in.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <span className="icon-tile"><ShieldCheck size={24} /></span>
      <p className="eyebrow">SAVOIR PLATFORM</p>
      <h2>Admin sign in.</h2>
      <p className="muted">Sign in with an authorized platform administrator account.</p>
      <GoogleAuthButton label="Continue with Google" returnTo="/operator" />
      <div className="auth-divider"><span>or continue with email</span></div>
      <form onSubmit={submit} aria-busy={busy}>
        <label>Email address<input name="email" type="email" autoComplete="username" disabled={busy} placeholder="you@company.com" required maxLength={255} /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" disabled={busy} placeholder="Enter your password" required /></label>
        <div className="auth-recovery-link"><Link href="/forgot-password">Forgot your password?</Link></div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary wide" disabled={busy}>
          {busy ? <><LoaderCircle className="spin" size={16} /> Signing in...</> : <>Sign in to admin <ArrowRight size={16} /></>}
        </button>
      </form>
      <p className="login-note"><Link href="/login">Customer sign in</Link></p>
    </AuthLayout>
  );
}
