import type { Project } from "@/types/phase2";

export function isProjectOverdue(
  project: Pick<Project, "status" | "end_date" | "is_archived">,
  todayDateStr: string
): boolean {
  if (project.is_archived) return false;
  if (project.status === "completed" || project.status === "cancelled") return false;
  if (!project.end_date) return false;
  return project.end_date < todayDateStr;
}

export function calculateMilestoneProgress(
  milestones: readonly { status: string }[]
): number {
  if (milestones.length === 0) return 0;
  const completed = milestones.filter((m) => m.status === "completed").length;
  return Math.round((completed / milestones.length) * 100);
}

export function summarizeProjects(
  projects: readonly Project[],
  todayDateStr: string
) {
  const activeList = projects.filter((p) => !p.is_archived);
  return {
    total: activeList.length,
    active: activeList.filter((p) => p.status === "active").length,
    completed: activeList.filter((p) => p.status === "completed").length,
    onHold: activeList.filter((p) => p.status === "on_hold").length,
    planning: activeList.filter((p) => p.status === "planning").length,
    overdue: activeList.filter((p) => isProjectOverdue(p, todayDateStr)).length,
    archived: projects.filter((p) => p.is_archived).length,
    totalBudget: activeList.reduce((s, p) => s + Number(p.budget ?? 0), 0),
    totalEstimatedCost: activeList.reduce((s, p) => s + Number(p.estimated_cost ?? 0), 0),
  };
}
