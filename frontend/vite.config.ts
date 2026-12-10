import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [
      tsConfigPaths(),
      // Use src/server.ts (our SSR error wrapper) as the server entry.
      tanstackStart({ server: { entry: "server" } }),
      ...(command === "build" ? [nitro()] : []),
      viteReact(),
      tailwindcss(),
    ],
    server: {
      proxy: {
        "/api": {
          target: env["VITE_API_PROXY_TARGET"] || "http://127.0.0.1:4000",
          changeOrigin: false,
        },
      },
    },
  };
});
