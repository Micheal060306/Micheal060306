import type { Prisma } from "@prisma/client";
import { db } from "./db";
import type { FileRow } from "@/components/file-table";

export async function fileRows(meId: string, where: Prisma.FileDocWhereInput): Promise<FileRow[]> {
  const files = await db.fileDoc.findMany({ where, include: { acks: { select: { userId: true } }, department: { select: { name: true } } }, orderBy: [{ folder: "asc" }, { createdAt: "desc" }] });
  return files.map((f) => ({ ...f, department: f.department?.name, acked: f.acks.some((a) => a.userId === meId), ackCount: f.acks.length }));
}
