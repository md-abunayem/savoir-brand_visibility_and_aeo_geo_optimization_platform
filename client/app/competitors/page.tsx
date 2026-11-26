"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CompetitorIntelligence } from "../../components/competitor-intelligence";
import { api } from "../../lib/api";
import type { Project } from "../../lib/types";

export default function CompetitorsPage() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get("project");
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadProject() {
      if (!projectId) {
        setProject(null);
        setError("Missing project selection.");
        setLoading(false);
        return;
      }

      try {
        const result = await api.request<{ projects: Project[] }>(
          `/v1/projects?limit=100`,
        );
        const match = result.projects?.find((entry) => entry.id === projectId);
        if (!active) return;

        if (!match) {
          setError("Project not found.");
          setProject(null);
          setLoading(false);
          return;
        }

        setProject(match);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load project.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProject();
    return () => {
      active = false;
    };
  }, [projectId]);

  const showPage = useMemo(
    () => Boolean(project && projectId),
    [project, projectId],
  );

  if (loading) {
    return (
      <main className="standalone" role="status" aria-live="polite">
        <p className="eyebrow">Savoir</p>
        <h1>Loading competitor intelligence…</h1>
      </main>
    );
  }

  if (error || !showPage) {
    return (
      <main className="standalone" role="alert">
        <p className="eyebrow">Savoir</p>
        <h1>Competitor Intelligence</h1>
        <p>{error ?? "Select a project to view competitor intelligence."}</p>
      </main>
    );
  }

  if (!project) {
    return null;
  }

  return <CompetitorIntelligence project={project} />;
}
