import { db } from "./db";

/** Active projects and the jobs this user may log against (empty assignee list = everyone). */
export async function timeOptions(userId: string) {
  const [projects, jobs] = await Promise.all([
    db.project.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" } }),
    db.job.findMany({ where: { status: { not: "COMPLETED" }, project: { status: "ACTIVE" } }, orderBy: { name: "asc" } }),
  ]);
  return {
    projects: projects.map((p) => ({ id: p.id, name: p.name, color: p.color, billable: p.billable })),
    jobs: jobs.filter((j) => !j.assigneeIds || j.assigneeIds.split(",").includes(userId)).map((j) => ({ id: j.id, name: j.name, projectId: j.projectId })),
  };
}
