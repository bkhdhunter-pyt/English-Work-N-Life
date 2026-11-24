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
  // cmu-pronouncing-dictionary is large; keep it out of the server bundle
  serverExternalPackages: ["cmu-pronouncing-dictionary"],
};

export default nextConfig;
