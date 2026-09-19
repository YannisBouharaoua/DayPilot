import { describe, expect, it } from "vitest";
import { actionCatalog, describeAction, isExternalWrite } from "./catalog";
import { writeToolNames } from "./schemas";

describe("action catalog", () => {
  it("describes every write tool with an unambiguous CTA", () => {
    for (const name of writeToolNames) expect(actionCatalog[name]).toBeDefined();
    expect(describeAction("create_email_draft")).toMatchObject({ type: "gmail.create_draft", title: "Create Gmail draft", cta: "Create draft", risk: "low" });
    expect(describeAction("send_email")).toMatchObject({ type: "gmail.send_email", title: "Send email", cta: "Approve & send", risk: "high" });
    expect(describeAction("create_calendar_event").cta).toBe("Create event");
    expect(describeAction("update_calendar_event").cta).toBe("Update event");
    expect(describeAction("delete_calendar_event").cta).toBe("Delete event");
    for (const name of writeToolNames) expect(actionCatalog[name].cta).not.toBe("Approve");
  });

  it("classifies external writes", () => {
    expect(isExternalWrite("create_task")).toBe(false);
    expect(isExternalWrite("send_email")).toBe(true);
    expect(isExternalWrite("create_calendar_event")).toBe(true);
  });
});
