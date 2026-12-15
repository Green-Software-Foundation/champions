import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";
import { loadEnv } from "vite";

// Use existing ALGOLIA_* names (no PUBLIC_ migration). Only inject search-safe
// values into the client — never ALGOLIA_WRITE_API_KEY.
const env = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");

// https://astro.build/config
export default defineConfig({
  site: "https://champions.greensoftware.foundation",
  integrations: [
    react(),
    tailwind({
      applyBaseStyles: false,
    }),
    sitemap(),
  ],
  image: {
    domains: ["github.com", "avatars.githubusercontent.com"],
  },
  vite: {
    define: {
      "import.meta.env.ALGOLIA_APP_ID": JSON.stringify(env.ALGOLIA_APP_ID ?? ""),
      "import.meta.env.ALGOLIA_SEARCH_ONLY_API_KEY": JSON.stringify(
        env.ALGOLIA_SEARCH_ONLY_API_KEY ?? ""
      ),
    },
  },
});
