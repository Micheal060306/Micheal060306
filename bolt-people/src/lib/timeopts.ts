import { db } from "./db";

/** Departments and the jobs this user may log against (empty assignee list = everyone). */
export async function timeOptions(userId: string) {
  const [departments, jobs] = await Promise.all([
    db.department.findMany({ orderBy: { name: "asc" } }),
    db.job.findMany({ where: { status: { not: "COMPLETED" } }, orderBy: { name: "asc" } }),
  ]);
  return {
    departments: departments.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    jobs: jobs.filter((j) => !j.assigneeIds || j.assigneeIds.split(",").includes(userId)).map((j) => ({ id: j.id, name: j.name, departmentId: j.departmentId })),
  };
}
