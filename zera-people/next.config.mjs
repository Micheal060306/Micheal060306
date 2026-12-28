import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  outputFileTracingRoot: root,
  // Uploaded files live in STORAGE_DIR at runtime; never bundle a local storage folder into a build.
  outputFileTracingExcludes: { "*": ["storage/**", ".env"] },
  async redirects() {
    return [
      ["/admin/employees", "/operations/employees"], ["/admin/attendance", "/operations/attendance/log"],
      ["/admin/leave", "/operations/leave/policy"], ["/admin/offboarding", "/operations/offboarding"], ["/admin/settings", "/settings/org"],
      ["/admin/audit", "/operations/data/activity"], ["/settings", "/settings/users"],
    ].map(([source, destination]) => ({ source, destination, permanent: false }));
  },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] }];
  },
  webpack(config) {
    config.resolve.alias["@"] = path.join(root, "src");
    return config;
  },
};
export default nextConfig;
