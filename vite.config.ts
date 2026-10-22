import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths let the built site work from a subfolder, such as a GitHub Pages project URL.
  base: "./",
  build: {
    rolldownOptions: {
      output: {
        // Each big library gets its own file, so the browser downloads them in parallel and can keep
        // them cached when only our own code changes.
        codeSplitting: {
          groups: [
            { name: "maplibre", test: /node_modules[\\/]maplibre-gl/ },
            { name: "firebase", test: /node_modules[\\/](firebase|@firebase)/ },
          ],
        },
      },
    },
    // MapLibre alone is about 1 MB minified, so Vite's default 500 kB warning would always fire for its
    // file. It is one library the map needs, not app code that could be split up further.
    chunkSizeWarningLimit: 1200,
  },
});
