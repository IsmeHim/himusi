import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Musi — Cozy Personal Music",
    short_name: "Musi",
    description: "Personal cozy music streaming PWA powered by Piped & YouTube",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FDF8F4",
    theme_color: "#FDF8F4",
    categories: ["music", "entertainment"],
    icons: [
      {
        src: "/icon",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/api/icon-512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
