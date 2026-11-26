"use client";

import { createContext } from "react";
import type { Project, User } from "./types";

export type WorkspaceContextValue = {
  user: User;
  projects: Project[];
  nextCursor: string | null;
};

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);
