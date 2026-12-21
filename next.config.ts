import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "8mb" }, // meal photos sent for macro estimates
    // Going back to a tab you opened in the last 30 seconds shows it straight away instead of reloading it.
    // Anything you change (a glass of water, a meal) still refreshes the pages it affects.
    staleTimes: { dynamic: 30, static: 180 },
    // Only bundle the icons a page uses.
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
