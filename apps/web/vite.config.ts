import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  base: "/protocollo-f/",
  plugins: [
    VitePWA({
      registerType: "prompt",
      manifest: {
        id: "/protocollo-f/",
        description: "Francesco Emergency Response System",
        orientation: "portrait-primary",
        categories: ["lifestyle", "utilities"],
        name: "PROTOCOLLO F",
        short_name: "Protocollo F",
        lang: "it",
        start_url: "/protocollo-f/",
        scope: "/protocollo-f/",
        display: "standalone",
        background_color: "#0d1214",
        theme_color: "#0d1214",
        icons: [192, 512].map((n) => ({
          src: n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
          purpose: n === 512 ? "any maskable" : "any",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{html,css,js,woff2,svg,png}"],
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
