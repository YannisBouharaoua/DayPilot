import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * `npm run test:db` — tests that need real SQL semantics, against a LOCAL
 * PostgreSQL (`TEST_DATABASE_URL`, default postgresql://<os user>@localhost:5432/iro_test).
 * The database is migrated in globalSetup and truncated between files.
 * Never points at Neon: see vitest.neon.config.ts for that.
 */
const url = process.env.TEST_DATABASE_URL ?? `postgresql://${process.env.USER ?? "postgres"}@localhost:5432/iro_test`;
if (/neon\.tech/i.test(url)) throw new Error("test:db must use a local PostgreSQL; use npm run test:neon for Neon");
if (!/test/i.test(new URL(url).pathname)) throw new Error(`TEST_DATABASE_URL database name must contain "test" (got ${new URL(url).pathname}); it is truncated by the tests`);

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/db/**/*.test.ts"],
    globalSetup: ["tests/db/global-setup.ts"],
    env: { DATABASE_URL: url, DIRECT_URL: url, DAYPILOT_DEMO: "false" },
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
