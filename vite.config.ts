import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react({ jsxRuntime: "classic" })],
  build: {
    lib: {
      entry: "src/index.tsx",
      formats: ["es"],
      fileName: () => "index.js",
    },
    rollupOptions: {
      // React and antd come from window.QwenPaw.host at runtime.
      external: ["react", "react-dom"],
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
});
