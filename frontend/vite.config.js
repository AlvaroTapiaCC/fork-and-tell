import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backendTarget = process.env.VITE_API_PROXY_TARGET ?? "http://localhost:8000";
const SERVICE_WORKER_SOURCE = new URL("./src/sw.js", import.meta.url);

// Vite names every bundle after its content hash, so the list of files the
// service worker precaches must come from the build itself. This plugin
// emits /sw.js with that list and with a cache version derived from it: a new
// build always installs a new cache, and an unchanged one keeps the old.
function serviceWorkerPrecachePlugin() {
  return {
    name: "service-worker-precache",
    apply: "build",
    generateBundle(_options, bundle) {
      const precacheUrls = Object.keys(bundle)
        .filter((fileName) => !fileName.endsWith(".map"))
        .map((fileName) => `/${fileName}`)
        .sort();
      const cacheVersion = createHash("sha256")
        .update(precacheUrls.join("\n"))
        .digest("hex")
        .slice(0, 12);
      const source = readFileSync(SERVICE_WORKER_SOURCE, "utf8")
        .replace("self.__PRECACHE_URLS", JSON.stringify(precacheUrls))
        .replace("self.__CACHE_VERSION", JSON.stringify(`app-shell-${cacheVersion}`));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerPrecachePlugin()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
    },
    proxy: {
      "/api": backendTarget,
      "/healthz": backendTarget,
      "/docs": backendTarget,
      "/openapi.json": backendTarget,
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    strictPort: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.js"],
  },
});
