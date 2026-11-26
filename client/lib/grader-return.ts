// Keep the public report handoff across account creation and sign-in.
export function graderReturnTo(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    const token = window.sessionStorage.getItem("savoir-grader-import");
    return token && /^[a-f0-9]{32}$/.test(token)
      ? `/onboarding?fromGrader=${token}` : fallback;
  } catch { return fallback; }
}
