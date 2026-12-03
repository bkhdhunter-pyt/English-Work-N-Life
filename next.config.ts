import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Phone access through `tailscale serve` (https://<machine>.<tailnet>.ts.net); see docs/phone-access.md
  allowedDevOrigins: ["**.ts.net"],
  // cmu-pronouncing-dictionary is large; keep it out of the server bundle
  serverExternalPackages: ["cmu-pronouncing-dictionary"],
};

export default nextConfig;
