import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "8mb" }, // meal photos sent for macro estimates
  },
};

export default nextConfig;
