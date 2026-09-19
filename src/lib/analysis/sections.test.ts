import { describe, expect, it } from "vitest";
import { buildBriefSections } from "./sections";

const now = new Date(2026, 8, 18, 9, 0, 0);
const local = (day: number, hour: number) => new Date(2026, 8, day, hour).toISOString();

describe("daily brief sections", () => {
  it("groups grounded records into attention / today / upcoming / fyi", () => {
    const sections = buildBriefSections({
      now,
      items: [
        { id: "i1", summary: "Reply about Saturday", reason: "Explicit request", category: "reply", priority: "HIGH", deadline: new Date("2026-09-19T00:00:00Z"), sourceType: "email", sourceId: "m1", requiresAction: true, suggestedAction: "Reply to the sender", sourceTitle: "Saturday availability", sourceFrom: "Acme Academy", sourceAt: new Date(local(18, 8)) },
        { id: "i2", summary: "Invoice charged automatically", reason: "No action", category: "payment", priority: "LOW", deadline: null, sourceType: "email", sourceId: "m2", requiresAction: false, suggestedAction: null },
      ],
      tasks: [
        { id: "t1", title: "Overdue task", description: null, status: "TODO", priority: "MEDIUM", dueAt: local(17, 10) },
        { id: "t2", title: "Later task", description: null, status: "TODO", priority: "LOW", dueAt: local(25, 10) },
        { id: "t3", title: "Done task", description: null, status: "DONE", priority: "LOW", dueAt: null },
      ],
      events: [
        { id: "e1", title: "Dentist", start: local(18, 10), end: local(18, 11) },
        { id: "e2", title: "Past event", start: local(18, 6), end: local(18, 7) },
        { id: "e3", title: "Next week", start: local(22, 10), end: local(22, 11) },
      ],
    });
    const byId = Object.fromEntries(sections.map((section) => [section.id, section.items.map((item) => item.id)]));
    expect(byId.attention).toEqual(["task:t1", "item:i1"]);
    expect(byId.today).toEqual(["event:e1"]);
    expect(byId.upcoming).toEqual(["event:e3", "task:t2"]);
    expect(byId.fyi).toEqual(["item:i2"]);
  });

  it("keeps a source reference and a prepare-able action on attention items", () => {
    const [attention] = buildBriefSections({ now, tasks: [], events: [], items: [
      { id: "i1", summary: "Provide documents", reason: "Requested before Sep 30", category: "document", priority: "HIGH", deadline: new Date("2026-09-30T00:00:00Z"), sourceType: "document", sourceId: "d1", requiresAction: true, suggestedAction: "Gather documents", sourceTitle: "letter.pdf" },
    ] });
    expect(attention.items[0].source).toMatchObject({ type: "document", id: "d1", title: "letter.pdf" });
    expect(attention.items[0].prepare).toMatchObject({ toolName: "create_task", arguments: { title: "Gather documents", priority: "HIGH", dueAt: "2026-09-30T00:00:00.000Z" } });
  });

  it("never invents items: empty inputs produce empty sections", () => {
    const sections = buildBriefSections({ now, items: [], tasks: [], events: [] });
    expect(sections.map((section) => section.items.length)).toEqual([0, 0, 0, 0]);
  });
});
