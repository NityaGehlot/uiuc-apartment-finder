import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths let the built site work from a subfolder, such as a GitHub Pages project URL.
  base: "./",
  build: {
    // MapLibre alone is about 1 MB minified, so Vite's default 500 kB warning would always fire.
    // It is one library the map needs, not app code that could be split up.
    chunkSizeWarningLimit: 1200,
  },
});
