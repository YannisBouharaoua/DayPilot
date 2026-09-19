import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MCP_BUNDLE, mcpServerArgs } from "./config";

describe("mcpServerArgs", () => {
  const dirs: string[] = [];
  const project = () => { const d = mkdtempSync(join(tmpdir(), "iro-mcp-")); dirs.push(d); return d; };
  afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

  it("runs the compiled bundle when it exists", () => {
    const cwd = project();
    mkdirSync(join(cwd, "dist/mcp"), { recursive: true }); writeFileSync(join(cwd, MCP_BUNDLE), "");
    expect(mcpServerArgs({ NODE_ENV: "production" }, cwd)).toEqual([join(cwd, MCP_BUNDLE)]);
  });

  it("falls back to the TypeScript source only in development", () => {
    const cwd = project();
    expect(mcpServerArgs({ NODE_ENV: "development" }, cwd)).toEqual(["--import", "tsx", join(cwd, "src/lib/mcp/server.ts")]);
    expect(() => mcpServerArgs({ NODE_ENV: "production" }, cwd)).toThrow(/npm run build:mcp/);
  });
});
