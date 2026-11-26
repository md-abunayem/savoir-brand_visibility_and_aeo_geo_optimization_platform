"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { WorkspaceView } from "./workspace";

const Workspace = dynamic(
  () => import("./workspace").then((module) => module.Workspace),
  {
    loading: () => (
      <main className="standalone" role="status" aria-live="polite">
        <p className="eyebrow">Savoir</p>
        <h1>Opening your workspace…</h1>
      </main>
    ),
  },
);

const workspaceViews: Record<string, WorkspaceView> = {
  "/dashboard": "overview",
  "/monitoring": "monitoring",
  "/prompts": "prompts",
  "/answers": "answers",
  "/visibility": "visibility",
  "/citations": "citations",
  "/competitors": "competitors",
  "/technical": "technical",
  "/axo": "axo",
  "/content": "content",
  "/actions": "actions",
  "/traffic": "traffic",
  "/reporting": "reporting",
  "/billing": "billing",
  "/account": "account",
};

export function WorkspaceRouter({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const portalView = pathname === "/projects" ? "projects" : pathname === "/projects/new" ? "new_project" : pathname === "/connections" ? "connections" : /^\/projects\/[^/]+\/settings$/.test(pathname ?? "") ? "project_settings" : /^\/projects\/[^/]+\/progress$/.test(pathname ?? "") ? "project_progress" : undefined;
  const view = portalView ?? (pathname ? workspaceViews[pathname] : undefined);
  return view ? <Workspace view={view}>{portalView ? children : undefined}</Workspace> : children;
}
