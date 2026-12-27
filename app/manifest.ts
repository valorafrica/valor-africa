import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nexora CRM",
    short_name: "Nexora",
    description: "Plateforme de gestion des opérations",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0a1020",
    theme_color: "#1E3A5F",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}