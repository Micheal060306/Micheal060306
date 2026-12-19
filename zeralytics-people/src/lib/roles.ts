export const isAdmin = (u: { role: string }) => u.role === "ADMIN" || u.role === "SUPER_ADMIN";
export const isManager = (u: { role: string }) => u.role === "MANAGER" || isAdmin(u);
