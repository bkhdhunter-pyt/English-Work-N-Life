import type { MetadataRoute } from "next";

/** Lets phones install the app ("Add to Home screen") and open it full screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "English, Work & Life",
    short_name: "EWL",
    description: "Speak Better. Work Smarter. Live Fuller. — Luyện Shadowing, Dictation và nói tiếng Anh với AI",
    lang: "vi",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0b1117",
    theme_color: "#0b1117",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
