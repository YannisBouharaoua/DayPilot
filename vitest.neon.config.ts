import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * `npm run test:neon` — manual / nightly. Runs the DB suite plus Neon-specific
 * checks against a DEDICATED Neon branch given by NEON_TEST_DATABASE_URL
 * (pooled) and NEON_TEST_DIRECT_URL (direct, for migrate deploy). Refuses the
 * application's own DATABASE_URL: the suite truncates every table.
 */
const url = process.env.NEON_TEST_DATABASE_URL;
const direct = process.env.NEON_TEST_DIRECT_URL ?? url;
if (!url) throw new Error("NEON_TEST_DATABASE_URL (a dedicated Neon test branch, pooled endpoint) is required for test:neon");
if (url === process.env.DATABASE_URL || direct === process.env.DIRECT_URL) throw new Error("test:neon must not target the application's DATABASE_URL/DIRECT_URL");

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/db/**/*.test.ts", "tests/neon/**/*.test.ts"],
    globalSetup: ["tests/db/global-setup.ts"],
    env: { DATABASE_URL: url, DIRECT_URL: direct, DAYPILOT_DEMO: "false", IRO_TEST_NEON: "1" },
    fileParallelism: false,
    testTimeout: 60_000,
  },
});
