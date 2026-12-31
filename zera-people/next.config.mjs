import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
// Sent with every page: no framing by other sites (clickjacking), no MIME sniffing, no referrer leaks,
// camera and location only for this site, and a content policy that only loads code from this site.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com", // the service worker fetches the fonts
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
];

const nextConfig = {
  poweredByHeader: false, // don't advertise the framework
  productionBrowserSourceMaps: false, // never ship readable source to the browser
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  outputFileTracingRoot: root,
  async redirects() {
    return [
      ["/admin/employees", "/operations/employees"], ["/admin/attendance", "/operations/attendance/log"],
      ["/admin/leave", "/operations/leave/policy"], ["/admin/offboarding", "/operations/offboarding"], ["/admin/settings", "/settings/org"],
      ["/admin/audit", "/operations/data/activity"], ["/settings", "/settings/users"],
    ].map(([source, destination]) => ({ source, destination, permanent: false }));
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/zera/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  webpack(config) {
    config.resolve.alias["@"] = path.join(root, "src");
    return config;
  },
};
export default nextConfig;
