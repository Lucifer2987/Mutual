import type { MetadataRoute } from "next";
import { DESIGN_TOKENS } from "@/lib/client/tokens";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mutual",
    short_name: "Mutual",
    description: "Double-blind crush matching. Only mutual likes are ever revealed.",
    start_url: "/",
    display: "standalone",
    background_color: DESIGN_TOKENS.colors.bg,
    theme_color: DESIGN_TOKENS.colors.bg,
    icons: [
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
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
