import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { "pet-ui": "src/mount.tsx" },
  outDir: "..",
  format: "iife",
  platform: "browser",
  dts: false,
  minify: false,
  sourcemap: false,
  clean: false,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  deps: {
    alwaysBundle: () => true,
  },
});
