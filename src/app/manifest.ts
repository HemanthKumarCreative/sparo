import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Savari",
    short_name: "Savari",
    description:
      "Plan routes and coordinate shared cabs with Savari.",
    id: "/",
    scope: "/",
    start_url: "/app",
    display: "standalone",
    background_color: "#F4F8F5",
    theme_color: "#08665C",
    // Lets getInstalledRelatedApps() report an existing install of this app.
    related_applications: [{ platform: "webapp", url: "/manifest.webmanifest" }],
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
