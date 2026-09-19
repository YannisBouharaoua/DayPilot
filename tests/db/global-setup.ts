import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";

/** Applies the migrations to the test database once per run (DIRECT_URL/DATABASE_URL come from the vitest config `env`). */
export default function setup(project: TestProject) {
  const env = { ...process.env, ...project.config.env } as NodeJS.ProcessEnv;
  const host = (() => { try { return new URL(env.DATABASE_URL ?? "").host; } catch { return "?"; } })();
  console.log(`[test:db] migrating ${host}`);
  try { execSync("npx prisma migrate deploy", { env, stdio: ["ignore", "pipe", "pipe"] }); }
  catch (error) { const e = error as { stderr?: Buffer }; throw new Error(`prisma migrate deploy failed on ${host}: ${e.stderr?.toString().split("\n").filter((l) => l.startsWith("Error")).join(" ") || "see output"}`); }
}
