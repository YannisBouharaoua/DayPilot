// Bundles the IRO MCP server (spawned by Codex once per user) into a single
// JavaScript file, so each user's process runs plain Node instead of loading
// the TypeScript runtime. Project code is bundled; node_modules stay external
// (Prisma's wasm runtime and better-sqlite3's native binding load from there).
import { build, context } from "esbuild";

export const MCP_ENTRY = "src/lib/mcp/server.ts";
export const MCP_OUTFILE = "dist/mcp/server.mjs";

const options = {
  entryPoints: [MCP_ENTRY],
  outfile: MCP_OUTFILE,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  sourcemap: false,
  legalComments: "none",
  logLevel: "info",
};

if (process.argv.includes("--watch")) {
  const ctx = await context(options);
  await ctx.watch();
  console.log(`[mcp] watching ${MCP_ENTRY} → ${MCP_OUTFILE}`);
} else {
  await build(options);
}
