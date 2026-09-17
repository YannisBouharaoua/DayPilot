import { resolve } from "node:path";

export function daypilotMcpConfig() {
  return {
    mcp_servers: {
      daypilot: {
        command: process.execPath,
        args: ["--import", "tsx", resolve(process.cwd(), "src/lib/mcp/server.ts")],
        env: { DAYPILOT_DEMO: process.env.DAYPILOT_DEMO ?? "true" },
        required: true,
        startup_timeout_sec: 20,
      },
    },
    web_search: "disabled",
  };
}
