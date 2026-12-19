import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/home",
    name: "Zeralytics People",
    short_name: "Zera People",
    description: "Check in with a selfie, plan your day, apply leave and approve requests.",
    start_url: "/home?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#110c22",
    theme_color: "#8B3DFF",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Check in", short_name: "Check in", url: "/home?source=shortcut", icons: [{ src: "/icons/sc-checkin.png", sizes: "96x96" }] },
      { name: "Apply leave", short_name: "Leave", url: "/leave?apply=1", icons: [{ src: "/icons/sc-leave.png", sizes: "96x96" }] },
      { name: "Approvals", short_name: "Approvals", url: "/home/approvals", icons: [{ src: "/icons/sc-approvals.png", sizes: "96x96" }] },
    ],
  };
}
