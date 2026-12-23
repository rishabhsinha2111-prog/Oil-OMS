import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RMC Oil Sauda",
    short_name: "Oil Sauda",
    description: "RMC Oil division sauda management",
    start_url: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: "#0f2942",
    icons: [
      { src: "/rmc-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/rmc-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
