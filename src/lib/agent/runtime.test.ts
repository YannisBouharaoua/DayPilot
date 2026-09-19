import { describe, expect, it } from "vitest";
import { agentRuntime, runtimeId } from "./runtime";

describe("agent runtime registry", () => {
  it("resolves the flag with aliases; development defaults to the per-user runtime, everything else to legacy", () => {
    expect(runtimeId({})).toBe("codex-legacy");
    expect(runtimeId({ NODE_ENV: "production" })).toBe("codex-legacy");
    expect(runtimeId({ NODE_ENV: "development" })).toBe("codex-user");
    expect(runtimeId({ NODE_ENV: "development", AGENT_RUNTIME: "codex-legacy" })).toBe("codex-legacy");
    expect(runtimeId({ AGENT_RUNTIME: "codex-user" })).toBe("codex-user");
    expect(runtimeId({ DAYPILOT_AGENT: "codex" })).toBe("codex-legacy");
    expect(() => runtimeId({ AGENT_RUNTIME: "nope" })).toThrow(/Unknown agent runtime/);
  });

  it("hands out one shared instance per runtime, so thread ownership survives across callers", () => {
    expect(agentRuntime({ AGENT_RUNTIME: "codex-user" })).toBe(agentRuntime({ AGENT_RUNTIME: "codex-user" }));
    expect(agentRuntime({ AGENT_RUNTIME: "codex-legacy" })).not.toBe(agentRuntime({ AGENT_RUNTIME: "codex-user" }));
  });
});
