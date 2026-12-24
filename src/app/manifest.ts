import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RacingGoo",
    short_name: "RacingGoo",
    description: "3D Highway Traffic Racing Game",
    start_url: "/",
    scope: "/",
    display: "fullscreen",
    orientation: "any",
    theme_color: "#0b0f1c",
    background_color: "#0b0f1c",
    categories: ["games", "racing"],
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
