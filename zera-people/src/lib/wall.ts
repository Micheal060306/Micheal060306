import { db } from "./db";

function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(d);
}

export async function wallPosts(meId: string, where: { departmentId?: string | null; feed?: string | null }) {
  const filter = where.feed !== undefined
    ? { OR: [{ departmentId: null }, ...(where.feed ? [{ departmentId: where.feed }] : [])] }
    : { departmentId: where.departmentId ?? null };
  const posts = await db.post.findMany({
    where: filter, orderBy: { createdAt: "desc" }, take: 30,
    include: { author: true, department: true, likes: true, comments: { include: { author: true }, orderBy: { createdAt: "asc" } } },
  });
  return posts.map((p) => ({
    id: p.id, author: p.author.name, photo: p.author.photo, designation: p.author.designation, where: p.department ? `${p.department.name} wall` : "Organization",
    body: p.body, when: ago(p.createdAt), liked: p.likes.some((l) => l.userId === meId), likes: p.likes.length, mine: p.authorId === meId,
    comments: p.comments.map((c) => ({ id: c.id, author: c.author.name, photo: c.author.photo, body: c.body, when: ago(c.createdAt) })),
  }));
}
