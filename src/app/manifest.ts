import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pulse",
    short_name: "Pulse",
    description: "Train together. Workouts, runs, swims and food with your friends.",
    start_url: "/me",
    display: "standalone",
    background_color: "#f4eee5",
    theme_color: "#f4eee5",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
