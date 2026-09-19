import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  // .iro/ holds the per-user Codex homes in development; Codex writes its own files there.
  globalIgnores([".next/**", "node_modules/**", "src/generated/**", "next-env.d.ts", ".iro/**", "dist/**"]),
]);
