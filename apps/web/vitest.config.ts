import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// O localStorage nativo do Node (ligado por padrão nas versões mais novas)
// encobre o do jsdom e fica undefined sem --localstorage-file. O Node 20
// (.nvmrc) não conhece a flag e não sobe com ela, daí a checagem.
const execArgv = process.allowedNodeEnvironmentFlags.has(
  "--experimental-webstorage",
)
  ? ["--no-experimental-webstorage"]
  : [];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "jsdom",
    include: ["**/*.spec.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**"],
    setupFiles: ["./vitest.setup.ts"],
    poolOptions: { forks: { execArgv } },
  },
});
