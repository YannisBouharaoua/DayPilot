import dotenv from "dotenv";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { toolSchemas, type ToolName } from "@/lib/tools/schemas";
import { dispatchTool } from "@/lib/tools/registry";

dotenv.config({ path: ".env.local" });
const server = new McpServer({ name: "daypilot", version: "0.1.0" });
const descriptions: Record<ToolName, string> = {
  search_emails: "Search Gmail. Read-only. Returns candidate messages.",
  read_email: "Read an email by message ID. Read-only.",
  get_calendar_events: "Read calendar events within a time range.",
  find_free_slots: "Find free calendar slots within a time range.",
  list_tasks: "List DayPilot tasks.",
  read_document: "Read extracted text of a stored document.",
  create_task: "Propose a task. Creates a PendingAction only; user approval is required.",
  create_email_draft: "Propose a Gmail draft. Creates a PendingAction only; user approval is required.",
  create_calendar_event: "Propose a calendar event. Creates a PendingAction only; user approval is required.",
};

for (const name of Object.keys(toolSchemas) as ToolName[]) {
  server.registerTool(name, {
    description: descriptions[name],
    inputSchema: toolSchemas[name],
    annotations: { readOnlyHint: name in toolSchemas && !(name.startsWith("create_")), destructiveHint: false, openWorldHint: false },
  }, async (args: unknown) => {
    try {
      const result = await dispatchTool(name, args);
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
    } catch (error) {
      return { isError: true, content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Tool failed" }] };
    }
  });
}

await server.connect(new StdioServerTransport());
