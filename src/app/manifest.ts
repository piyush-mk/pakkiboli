import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pakkiboli",
    short_name: "Pakkiboli",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f5f7",
    theme_color: "#1c4e9d",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  }
}
