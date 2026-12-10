import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aquário Plantado — Controlador",
    short_name: "Aquário",
    description: "Controle de fotoperíodo, CO2, temperatura e tomadas do aquário",
    start_url: "/",
    display: "standalone",
    background_color: "#14161a",
    theme_color: "#14161a",
    orientation: "portrait",
    icons: [
      {
        src: "/fishy-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/fishy-icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/fishy-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}