import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";

import sitemap from "@astrojs/sitemap";

// https://astro.build/config
export default defineConfig({
  site: "https://champions.greensoftware.foundation",
  integrations: [react(), tailwind({
    applyBaseStyles: false
  }), sitemap()],
  image: {
    domains: ["github.com", "avatars.githubusercontent.com"],
  },
});