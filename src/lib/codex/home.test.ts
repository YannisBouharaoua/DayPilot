import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codexRoot, ensureHome, hasStoredAuth, homeHash, homePath, removeHome, userConfigToml } from "./home";

const tmp = mkdtempSync(join(tmpdir(), "iro-home-"));
const env = { NODE_ENV: "test", IRO_CODEX_ROOT: tmp, IRO_CODEX_PATH_SECRET: "test-secret" };
afterEach(() => { for (const name of ["a", "b"]) rmSync(homePath(name, env), { recursive: true, force: true }); });

describe("codex home", () => {
  it("derives a stable, non-reversible directory name per user", () => {
    expect(homeHash("a", env)).toHaveLength(32);
    expect(homeHash("a", env)).toBe(homeHash("a", env));
    expect(homeHash("a", env)).not.toBe(homeHash("b", env));
    expect(homeHash("a", env)).not.toBe(homeHash("a", { ...env, IRO_CODEX_PATH_SECRET: "other" }));
    expect(homePath("a", env)).not.toContain("/a");
    expect(() => homeHash("../x", env)).toThrow();
  });

  it("requires explicit root and secret outside development", () => {
    expect(() => codexRoot({ NODE_ENV: "production" })).toThrow(/IRO_CODEX_ROOT/);
    expect(() => homeHash("a", { NODE_ENV: "production", IRO_CODEX_ROOT: tmp })).toThrow(/IRO_CODEX_PATH_SECRET/);
    expect(codexRoot({ NODE_ENV: "development" }, "/proj")).toBe("/proj/.iro/codex-homes");
  });

  it("materializes a 0700 home with IRO's config and nothing from ~/.codex", () => {
    const home = ensureHome("a", { model: "gpt-test" }, env);
    expect(home.created).toBe(true);
    expect(statSync(home.path).mode & 0o777).toBe(0o700);
    const config = readFileSync(join(home.path, "config.toml"), "utf8");
    expect(config).toContain('model = "gpt-test"');
    expect(config).toContain("plugins = false");
    expect(config).toContain('web_search = "disabled"');
    expect(config).not.toContain("marketplaces");
    expect(hasStoredAuth(home.path)).toBe(false);
    expect(ensureHome("a", { model: "gpt-test" }, env).created).toBe(false);
  });

  it("rewrites config when IRO's settings change and removes homes only under the root", () => {
    const home = ensureHome("a", { model: "one" }, env);
    ensureHome("a", { model: "two" }, env);
    expect(readFileSync(join(home.path, "config.toml"), "utf8")).toContain('model = "two"');
    expect(() => removeHome("/etc", env)).toThrow();
    removeHome(home.path, env);
    expect(existsSync(home.path)).toBe(false);
  });

  it("config never enables what IRO does not need", () => {
    const toml = userConfigToml({ model: null });
    for (const feature of ["plugins", "apps", "browser_use", "computer_use", "shell_tool", "hooks"]) expect(toml).toContain(`${feature} = false`);
    expect(toml).not.toContain("model =");
  });
});
